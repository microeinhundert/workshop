import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import type { Definition, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { calledDefinition } from '../called-definition.ts';
import { isMemberNamed } from '../member-name.ts';
import { containsNode, isNodeOfType, isRuntimeFunction, parentOfType } from '../node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../references.ts';
import { returnedExpressions } from '../returned-expressions.ts';
import { resolveVariable } from '../scope.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { FAILURES_SUFFIX, isFailureClass } from './failure-classes.ts';
import { alternativesOf, heldBy } from './held-values.ts';
import { PLATFORM_FAILURES } from './object-constructions.ts';
import { pipeCall } from './pipe-calls.ts';

/**
 * The owner of the failure classes of `effect/cli`.
 */
const CLI_FAILURES = 'CliError.';

/**
 * A call or a `new`, which may build a failure.
 */
export type Construction = ESTree.CallExpression | ESTree.NewExpression;

/**
 * The references a file's failures are read through, which {@link givesFailure} takes.
 */
export const failureReferences = (sourceCode: SourceCode): References => {
  return packageAndGlobalReferences(sourceCode, 'effect', 'effect/cli');
};

/**
 * Whether an import reads a module of failures (`#src/shared/model/command-failures.ts`),
 * the only ones that declare them (`house/failure-module-name`).
 */
const isFailuresModule = (declaration: ESTree.Node): declaration is ESTree.ImportDeclaration => {
  return declaration.type === 'ImportDeclaration' && pipe(declaration.source.value, String.replace(/\.ts$/u, ''), String.endsWith(FAILURES_SUFFIX));
};

/**
 * Whether an import reads a module of the package itself, by a relative path or a subpath (`#src/…`).
 */
const isOwnModule = (declaration: ESTree.Node): declaration is ESTree.ImportDeclaration => {
  return declaration.type === 'ImportDeclaration' && /^[#.]/u.test(declaration.source.value);
};

/**
 * Whether a definition is a failure class: one of the module itself, or an import from a module of failures.
 */
const definesFailure = (references: References, { node }: Definition): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ClassDeclaration', isFailureClass(references)),
    Match.discriminator('type')('ImportSpecifier', ({ parent }) => {
      return isFailuresModule(parent);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an expression is a schema that is no failure class: a call of a function of `Schema` without `Error` in its
 * path, piped or annotated or not (`Schema.Struct({ … }).annotate({ … })`).
 */
const isPlainSchema = (references: References, expression: ESTree.Node): boolean => {
  const written = unwrapSyntax(expression);

  if (written.type !== 'CallExpression') {
    return false;
  }

  const piped = pipeCall(references, written);

  if (Option.isSome(piped)) {
    return isPlainSchema(references, piped.value.value);
  }

  const { callee } = written;

  if (callee.type === 'MemberExpression' && callee.object.type === 'CallExpression') {
    return isPlainSchema(references, callee.object);
  }

  return isReferenceStartingWith(references, callee, 'Schema.') && !Option.exists(referencePath(references, callee), String.includes('Error'));
};

/**
 * Whether a definition shows that what it defines is no failure class: another class of the module, a `const` of a
 * plain schema, a name of Effect without `Error` in its path, or an import from a module of the package that is no
 * module of failures. An import from another package is not told.
 */
const definesNoFailure = (references: References, { name, node }: Definition): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ClassDeclaration', Predicate.not(isFailureClass(references))),
    Match.discriminator('type')('VariableDeclarator', ({ init }) => {
      return Option.exists(Option.fromNullishOr(init), (value) => {
        return isPlainSchema(references, value);
      });
    }),
    Match.discriminator('type')('ImportNamespaceSpecifier', 'ImportSpecifier', ({ parent }) => {
      return Option.match(referencePath(references, name), {
        onNone: () => {
          return isOwnModule(parent) && !isFailuresModule(parent);
        },
        onSome: Predicate.not(String.includes('Error')),
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the file shows that the owner of a call of `make` or of a `new` is no
 * failure class, as `PubSub` of `PubSub.make({ … })` ({@link definesNoFailure}).
 */
export const isShownNoFailure = (references: References, { callee }: Construction): boolean => {
  return pipe(
    Option.liftPredicate(callee, isNodeOfType('MemberExpression')),
    Option.match({
      onNone: Function.constant<ESTree.Node>(callee),
      onSome: ({ object }) => {
        return object;
      },
    }),
    Option.liftPredicate(isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists(({ defs }) => {
      return Array.some(defs, (definition) => {
        return definesNoFailure(references, definition);
      });
    }),
  );
};

/**
 * Whether a node names a failure class. A schema of a module of failures (`ReasonSchema`) is none.
 */
const isFailureName = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'Identifier' || pipe(node.name, String.endsWith('Schema'))) {
    return false;
  }

  return Option.exists(resolveVariable(references.sourceCode, node), ({ defs }) => {
    return Array.some(defs, (definition) => {
      return definesFailure(references, definition);
    });
  });
};

/**
 * Whether a node is a call or a `new`.
 */
export const isConstruction = (node: ESTree.Node): node is Construction => {
  return node.type === 'CallExpression' || node.type === 'NewExpression';
};

/**
 * Whether a call or a `new` builds a failure: `Failure.make(…)`, `new Failure(…)`, or
 * one of Effect's own (`PlatformError.systemError(…)`, `CliError.ShowHelp.make(…)`).
 * A failure class of another package is not told from any other class.
 */
const buildsFailure = (references: References, { callee, type }: Construction): boolean => {
  if (type !== 'CallExpression') {
    return isFailureName(references, callee);
  }

  if (isReferenceTo(references, callee, PLATFORM_FAILURES)) {
    return true;
  }

  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'make')) {
    return false;
  }

  return isFailureName(references, callee.object) || isReferenceStartingWith(references, callee, CLI_FAILURES);
};

/**
 * Whether only a field of what a call or a `new` gives is read, as in `Refused.make({ … }).message`, so nothing keeps
 * the object. A method that is called, such as `pipe`, may keep it.
 */
export const isReadForField = (node: Construction): boolean => {
  return pipe(
    parentOfType(node, 'MemberExpression'),
    Option.filter(({ object }) => {
      return object === node;
    }),
    Option.exists((member) => {
      const called = Option.map(parentOfType(member, 'CallExpression'), ({ callee }) => {
        return callee;
      });

      return !containsNode(called, member);
    }),
  );
};

/**
 * How many helpers of the file a call is followed through, which ends one that calls itself.
 */
const HELPER_LIMIT = 4;

/**
 * How a function of the file is asked for a failure: whether it has to give one on each of its returns and branches or
 * on one of them, and how many functions were followed to it.
 */
interface Asked {
  readonly helpers: number;
  readonly onEach: boolean;
}

/**
 * Whether there are nodes, and each of them satisfies a condition.
 */
const holdsOnEach = (nodes: readonly ESTree.Node[], condition: Predicate.Predicate<ESTree.Node>): boolean => {
  return Array.isReadonlyArrayNonEmpty(nodes) && Array.every(nodes, condition);
};

/**
 * Whether one of some nodes satisfies a condition.
 */
const holdsOnOne = (nodes: readonly ESTree.Node[], condition: Predicate.Predicate<ESTree.Node>): boolean => {
  return Array.some(nodes, condition);
};

/**
 * What the function of the file that a call calls returns;
 * nothing for a generator, whose body runs later than its call.
 */
const returnedByCall = ({ sourceCode }: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  return pipe(
    calledDefinition(sourceCode, call),
    Option.filter(isRuntimeFunction),
    Option.filter(({ generator }) => {
      return !generator;
    }),
    Option.match({
      onNone: Array.empty<ESTree.Node>,
      onSome: (definition) => {
        return returnedExpressions(sourceCode, definition);
      },
    }),
  );
};

/**
 * Whether a call or a `new` gives a failure: it builds one itself, or it calls a function of the file that does, itself
 * or through another, by returning a failure or what holds one ({@link heldBy}): a field of one is not enough.
 */
const isFailureGiven = (references: References, node: Construction, { helpers, onEach }: Asked): boolean => {
  if (buildsFailure(references, node)) {
    return true;
  }

  if (node.type !== 'CallExpression' || helpers >= HELPER_LIMIT) {
    return false;
  }

  const holds = onEach ? holdsOnEach : holdsOnOne;

  /**
   * Whether a value is a failure or holds one.
   */
  const keepsFailure = (value: ESTree.Node): boolean => {
    return holds(alternativesOf(value), (alternative) => {
      const asked: Asked = {
        helpers: helpers + 1,
        onEach,
      };

      if (isConstruction(alternative) && isFailureGiven(references, alternative, asked)) {
        return true;
      }

      return Array.some(heldBy(references, alternative), keepsFailure);
    });
  };

  return holds(returnedByCall(references, node), keepsFailure);
};

/**
 * Whether a call or a `new` gives a failure each time it runs ({@link isFailureGiven}):
 * a function of the file that fails only for some input gives none.
 */
export const givesFailure = (references: References, node: Construction): boolean => {
  return isFailureGiven(references, node, {
    helpers: 0,
    onEach: true,
  });
};

/**
 * Whether a call or a `new` may give a failure ({@link isFailureGiven}), on one return or one branch at least.
 */
export const mayGiveFailure = (references: References, node: Construction): boolean => {
  return isFailureGiven(references, node, {
    helpers: 0,
    onEach: false,
  });
};
