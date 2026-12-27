import { Array, Function, Match, Option, pipe, type Predicate } from 'effect';
import type { ESTree, Variable } from 'vite-plus/lint/plugins';

import { writtenValue } from '../called-definition.ts';
import { holdsNode } from '../child-nodes.ts';
import { stableConstInitializer } from '../const-initializers.ts';
import { readsOf } from '../declared-reads.ts';
import { ancestorsBelowProgram } from '../node-ancestors.ts';
import { type IdentifierNode, isNodeOfType, listContainsNode, parentOfType } from '../node-types.ts';
import { isReferenceStartingWith, isReferenceTo, referencePath, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { pipeCall } from './pipe-calls.ts';

/**
 * How many names a captured context is followed through.
 */
const NAME_LIMIT = 4;

/**
 * The identifier an expression reads its value from: itself, or the owner of a member (`state` of `state.scope`).
 */
export const readIdentifier = (expression: ESTree.Node): Option.Option<IdentifierNode> => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some<IdentifierNode>(identifier);
    }),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return readIdentifier(object);
    }),
    Match.orElse(Option.none<IdentifierNode>),
  );
};

/**
 * The binding an expression reads its value from ({@link readIdentifier}).
 */
const readVariable = ({ sourceCode }: References, expression: ESTree.Node): Option.Option<Variable> => {
  return Option.flatMap(readIdentifier(expression), (identifier) => {
    return resolveVariable(sourceCode, identifier);
  });
};

/**
 * What the declaration of a binding is initialized with, a destructuring one included.
 */
const initializerOf = ({ defs }: Variable): Option.Option<ESTree.Node> => {
  return pipe(
    Array.head(defs),
    Option.map(({ node }) => {
      return node;
    }),
    Option.filter(isNodeOfType('VariableDeclarator')),
    Option.flatMapNullishOr(({ init }) => {
      return init;
    }),
  );
};

/**
 * What an expression takes a value out of: the context a function of `Context` reads, given first or piped into it
 * (`Context.get(context, Scope.Scope)`), or the expression itself.
 */
const takenFrom = (references: References, expression: ESTree.Node): ESTree.Node => {
  const written = unwrapSyntax<ESTree.Node>(expression);

  if (written.type !== 'CallExpression') {
    return written;
  }

  const piped = Option.map(pipeCall(references, written), ({ value }): ESTree.Node => {
    return value;
  });

  const given = Option.filter(Array.head(written.arguments), () => {
    return isReferenceStartingWith(references, written.callee, 'Context.');
  });

  return pipe(piped, Option.orElse(Function.constant(given)), Option.getOrElse(Function.constant(written)));
};

/**
 * Whether a value comes from outside a function: it is read from a binding that the function declares neither as a
 * parameter nor in its body, or from one in its body that takes it from there (`const scope = layerScope`,
 * `const { scope } = state`, `const scope = Context.get(context, Scope.Scope)`).
 */
const comesFromOutside = (references: References, fn: ESTree.Node, value: ESTree.Node): boolean => {
  /**
   * Whether an expression comes from outside, read through a number of names already.
   */
  const isOutside = (expression: ESTree.Node, names: number): boolean => {
    return Option.exists(readVariable(references, expression), (variable) => {
      const isDeclaredThere = Array.some(variable.defs, ({ name }) => {
        return listContainsNode(ancestorsBelowProgram(name), fn);
      });

      if (!isDeclaredThere || names > NAME_LIMIT) {
        return !isDeclaredThere;
      }

      return Option.exists(initializerOf(variable), (initializer) => {
        return isOutside(takenFrom(references, initializer), names + 1);
      });
    });
  };

  return isOutside(value, 0);
};

/**
 * The functions of Effect that make a scope which lives until something closes it.
 */
const SCOPE_MAKERS = ['Scope.make', 'Scope.makeUnsafe'];

/**
 * The functions of Effect that make a scope inside another one, given first, which closes it at the latest when it is
 * closed itself.
 */
const SCOPE_FORKS = ['Scope.fork', 'Scope.forkUnsafe'];

/**
 * The functions of Effect that close a scope.
 */
const SCOPE_CLOSERS = ['Scope.close', 'Scope.closeUnsafe'];

/**
 * The functions of Effect that a scope is only lent to: none of them closes it.
 */
const SCOPE_BORROWERS = ['Context.make', 'Effect.forkIn', 'Effect.provideService', 'Scope.fork', 'Scope.forkUnsafe', 'Scope.provide'];

/**
 * Whether the file does not show what a release does: it is a name, or a call of one, that stands for no function of
 * the file and none of `effect` (an import, a parameter, `makeRelease()`). A function of `effect` is known:
 * `Function.constant(Effect.void)` and `Effect.log` close nothing.
 */
const isUnseenRelease = (references: References, release: ESTree.Node): boolean => {
  const named = Option.match(Option.liftPredicate(release, isNodeOfType('CallExpression')), {
    onNone: Function.constant(release),
    onSome: ({ callee }): ESTree.Node => {
      return callee;
    },
  });

  return Option.isSome(readIdentifier(named)) && Option.isNone(referencePath(references, named));
};

/**
 * Whether code closes a scope: it reads one of the {@link SCOPE_CLOSERS}, or gives an `Effect.acquireRelease` a release
 * that does, or one that may ({@link isUnseenRelease}).
 */
const closesScope = (references: References, code: ESTree.Node): boolean => {
  const { sourceCode } = references;

  return holdsNode(code, sourceCode.visitorKeys, (node) => {
    if (isReferenceTo(references, node, SCOPE_CLOSERS)) {
      return true;
    }

    if (node.type !== 'CallExpression' || !isReferenceTo(references, node.callee, ['Effect.acquireRelease'])) {
      return false;
    }

    return Option.exists(Array.get(node.arguments, 1), (release) => {
      const written = writtenValue(sourceCode, release);

      return isUnseenRelease(references, written) || closesScope(references, written);
    });
  });
};

/**
 * Whether an initializer makes a scope that nothing in it closes: with `Scope.make()`, or with `Scope.fork(scope)` of a
 * scope that lasts.
 */
const makesOpenScope = (references: References, initializer: ESTree.Node, lasts: Predicate.Predicate<ESTree.Node>): boolean => {
  const { visitorKeys } = references.sourceCode;

  if (closesScope(references, initializer)) {
    return false;
  }

  return holdsNode(initializer, visitorKeys, (node) => {
    if (node.type !== 'CallExpression') {
      return false;
    }

    if (isReferenceTo(references, node.callee, SCOPE_FORKS)) {
      return Option.exists(Array.head(node.arguments), lasts);
    }

    return isReferenceTo(references, node.callee, SCOPE_MAKERS);
  });
};

/**
 * Whether a value is a scope that the code makes and never closes ({@link makesOpenScope}): a binding of one that is
 * given to nothing but the {@link SCOPE_BORROWERS}. One that is closed, returned or handed to any other function may
 * end.
 */
const isNeverClosed = (references: References, value: ESTree.Node, lasts: Predicate.Predicate<ESTree.Node>): boolean => {
  return Option.exists(readVariable(references, value), (variable) => {
    const isMade = Option.exists(initializerOf(variable), (initializer) => {
      return makesOpenScope(references, initializer, lasts);
    });

    if (!isMade) {
      return false;
    }

    return Array.every(readsOf([variable]), (read) => {
      return Option.exists(parentOfType(read, 'CallExpression'), ({ callee }) => {
        return isReferenceTo(references, callee, SCOPE_BORROWERS);
      });
    });
  });
};

/**
 * Whether a scope outlives every call of a function that forks into it: it comes from outside the function, as that of
 * the layer that makes the service, or nothing closes it, or only such a scope that it is forked from does. A scope the
 * function takes as a parameter ends with its caller's, and one it opens and closes itself with the call.
 */
export const isLastingScope = (references: References, fn: ESTree.Node, scope: ESTree.Node): boolean => {
  /**
   * Whether a scope outlives the calls, forked from a number of scopes already.
   */
  const lasts = (value: ESTree.Node, forks: number): boolean => {
    if (comesFromOutside(references, fn, value)) {
      return true;
    }

    return (
      forks <= NAME_LIMIT &&
      isNeverClosed(references, value, (parent) => {
        return lasts(parent, forks + 1);
      })
    );
  };

  return lasts(scope, 0);
};

/**
 * Whether a value is a captured context, which holds every service of the fiber it was read in, its scope included: a
 * `const` of an `Effect.context()`, or of another such `const`, unless `Context.pick` takes services out of it.
 */
const isCapturedContext = (references: References, value: ESTree.Node, names = 0): boolean => {
  const { sourceCode } = references;

  /**
   * Whether an initializer reads a function of Effect.
   */
  const reads = (initializer: ESTree.Node, path: string): boolean => {
    return holdsNode(initializer, sourceCode.visitorKeys, (node) => {
      return isReferenceTo(references, node, [path]);
    });
  };

  return pipe(
    readIdentifier(value),
    Option.flatMap((identifier) => {
      return resolveVariable(sourceCode, identifier);
    }),
    Option.flatMap(stableConstInitializer),
    Option.exists((initializer) => {
      if (reads(initializer, 'Context.pick') || names > NAME_LIMIT) {
        return false;
      }

      return reads(initializer, 'Effect.context') || isCapturedContext(references, initializer, names + 1);
    }),
  );
};

/**
 * Whether a call names the tag of a scope with a scope that outlives the calls of a function ({@link isLastingScope}):
 * `Effect.provideService(Scope.Scope, scope)`, `Context.make(Scope.Scope, scope)`.
 */
const pairsLastingScope = (references: References, fn: ESTree.Node, call: ESTree.CallExpression): boolean => {
  const namesScope = Array.some(call.arguments, (argument) => {
    return isReferenceTo(references, argument, ['Scope.Scope']);
  });

  if (!namesScope) {
    return false;
  }

  return Option.exists(Array.last(call.arguments), (value) => {
    return isLastingScope(references, fn, value);
  });
};

/**
 * Whether a context that a function provides holds a scope that outlives its calls: a captured context from outside it
 * ({@link isCapturedContext}), or one that is made of such a scope.
 */
const holdsLastingScope = (references: References, fn: ESTree.Node, context: ESTree.Node): boolean => {
  if (isCapturedContext(references, context)) {
    return comesFromOutside(references, fn, context);
  }

  return holdsNode(writtenValue(references.sourceCode, context), references.sourceCode.visitorKeys, (node) => {
    return isNodeOfType('CallExpression')(node) && pairsLastingScope(references, fn, node);
  });
};

/**
 * Whether a function provides a scope that outlives its calls ({@link isLastingScope}), by itself or in a context.
 */
export const providesLastingScope = (references: References, fn: ESTree.Node): boolean => {
  return holdsNode(fn, references.sourceCode.visitorKeys, (node) => {
    if (node.type !== 'CallExpression') {
      return false;
    }

    if (isReferenceTo(references, node.callee, ['Effect.provideService'])) {
      return pairsLastingScope(references, fn, node);
    }

    return Option.exists(Array.last(node.arguments), (value) => {
      if (isReferenceTo(references, node.callee, ['Scope.provide'])) {
        return isLastingScope(references, fn, value);
      }

      return isReferenceTo(references, node.callee, ['Effect.provide', 'Effect.provideContext']) && holdsLastingScope(references, fn, value);
    });
  });
};
