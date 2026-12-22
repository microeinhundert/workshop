import { Array, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from './child-nodes.ts';
import { isEffectFnCall } from './effect-fn-body.ts';
import { stableConstInitializer } from './local-definitions.ts';
import { ancestorsBelowProgram } from './node-ancestors.ts';
import { type IdentifierNode, isNodeOfType, isRuntimeFunction, listContainsNode, type PropertyNode } from './node-types.ts';
import { isReferenceTo, referencePath, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The functions of Effect that take a service's value: those of `Layer` and `Context`, and the `of` of a service.
 */
const SERVICE_TAKER = /^(?:Context|Layer)\.|\.of$/u;

/**
 * Whether a call hands its arguments to a function of Effect that runs them, not to one that takes a service's value.
 */
const runsItsHandlers = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(referencePath(references, call.callee), (path) => {
    return !SERVICE_TAKER.test(path);
  });
};

/**
 * Whether an object literal holds the handlers of a function of Effect that the layer runs
 * (`Effect.matchEffect(effect, { onSuccess })`), not the methods of a service, which a function of `Layer` or
 * `Context`, a service's `of` or a `return` takes.
 */
const holdsHandlers = (references: References, { parent }: ESTree.ObjectExpression): boolean => {
  return parent.type === 'CallExpression' && runsItsHandlers(references, parent);
};

/**
 * The property a node is when it is a method: a function, or a call of `Effect.fn`, that an object literal holds, but
 * for the handlers of an effect ({@link holdsHandlers}).
 */
const asMethod = (references: References, node: ESTree.Node): Option.Option<PropertyNode> => {
  if (node.type !== 'Property' || node.parent.type !== 'ObjectExpression' || holdsHandlers(references, node.parent)) {
    return Option.none();
  }

  if (!isRuntimeFunction(node.value) && !isEffectFnCall(references, node.value)) {
    return Option.none();
  }

  return Option.some(node);
};

/**
 * The innermost method of an object that a node is written in ({@link asMethod}).
 */
const enclosingMethod = (references: References, node: ESTree.Node): Option.Option<PropertyNode> => {
  return Array.findFirst(ancestorsBelowProgram(node), (ancestor) => {
    return asMethod(references, ancestor);
  });
};

/**
 * The `const` that holds the object of a method, written out or given to a call (`const service = Jobs.of({ … })`).
 */
const objectDeclarator = ({ parent: object }: PropertyNode): Option.Option<ESTree.VariableDeclarator> => {
  const { parent } = object;
  const holder = Predicate.isNotNullish(parent) && parent.type === 'CallExpression' ? parent.parent : parent;

  return Option.filter(Option.fromNullishOr(holder), isNodeOfType('VariableDeclarator'));
};

/**
 * Whether a member is run where it is read: it is called, or handed to a function of Effect that runs it.
 */
const isRunThere = (references: References, member: ESTree.MemberExpression): boolean => {
  const { parent } = member;

  if (parent.type !== 'CallExpression') {
    return false;
  }

  if (parent.callee === member) {
    return true;
  }

  return listContainsNode(parent.arguments, member) && runsItsHandlers(references, parent);
};

/**
 * The member an identifier is read for, when it is one of the method's name: `handlers.onChange` of `handlers`.
 */
const memberNamedAs = (method: PropertyNode, identifier: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  return pipe(
    Option.fromNullishOr(identifier.parent),
    Option.filter(isNodeOfType('MemberExpression')),
    Option.filter(({ object }) => {
      return object === identifier;
    }),
    Option.filter(({ computed, property }) => {
      const name = staticKeyName({
        computed,
        key: property,
      });

      return Option.exists(name, (written) => {
        return Option.contains(staticKeyName(method), written);
      });
    }),
  );
};

/**
 * Whether the code around an object runs a method of it itself, outside every method: `yield* handlers.onChange(first)`
 * for `const handlers = { onChange }`. A function taken out of its object is not followed.
 */
const isRunByItsOwner = (references: References, method: PropertyNode): boolean => {
  return pipe(
    Option.toArray(objectDeclarator(method)),
    Array.flatMap((declarator) => {
      return references.sourceCode.getDeclaredVariables(declarator);
    }),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.some(({ identifier }) => {
      return Option.exists(memberNamedAs(method, identifier), (member) => {
        return isRunThere(references, member) && Option.isNone(enclosingMethod(references, member));
      });
    }),
  );
};

/**
 * The method of a service that a node is written in, which runs in the fiber and the scope of its caller; none for a
 * method that the code around its object runs itself ({@link isRunByItsOwner}).
 */
export const serviceMethodAround = (references: References, node: ESTree.Node): Option.Option<PropertyNode> => {
  return Option.filter(enclosingMethod(references, node), (method) => {
    return !isRunByItsOwner(references, method);
  });
};

/**
 * The identifier an expression reads its value from: itself, or the owner of a member (`state` of `state.scope`).
 */
const readIdentifier = (expression: ESTree.Node): Option.Option<IdentifierNode> => {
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
 * Whether a value is read from a binding that the method does not declare, neither as a parameter nor in its body.
 */
const comesFromOutside = (references: References, method: PropertyNode, value: ESTree.Node): boolean => {
  return pipe(
    readIdentifier(value),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists(({ defs }) => {
      return !Array.some(defs, ({ name }) => {
        return listContainsNode(ancestorsBelowProgram(name), method);
      });
    }),
  );
};

/**
 * Whether a value is a captured context, which holds every service of the fiber it was read in, its scope included: a
 * `const` of an `Effect.context()`, unless `Context.pick` takes services out of it.
 */
const isCapturedContext = (references: References, value: ESTree.Node): boolean => {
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
      return reads(initializer, 'Effect.context') && !reads(initializer, 'Context.pick');
    }),
  );
};

/**
 * Whether a call, given the value it provides, provides a scope: `Scope.provide(scope)`,
 * `Effect.provideService(Scope.Scope, scope)`, or a captured context ({@link isCapturedContext}).
 */
const providesScope = (references: References, call: ESTree.CallExpression, value: ESTree.Node): boolean => {
  if (isReferenceTo(references, call.callee, ['Scope.provide'])) {
    return true;
  }

  if (isReferenceTo(references, call.callee, ['Effect.provideService'])) {
    return Array.some(call.arguments, (argument) => {
      return isReferenceTo(references, argument, ['Scope.Scope']);
    });
  }

  return isReferenceTo(references, call.callee, ['Effect.provide', 'Effect.provideContext']) && isCapturedContext(references, value);
};

/**
 * Whether a method provides a scope that is not its caller's: one it reads from outside itself, as that of the layer
 * that makes the service. A scope it opens itself or takes as a parameter is not.
 */
export const providesOuterScope = (references: References, method: PropertyNode): boolean => {
  return holdsNode(method, references.sourceCode.visitorKeys, (node) => {
    if (node.type !== 'CallExpression') {
      return false;
    }

    return Option.exists(Array.last(node.arguments), (value) => {
      return providesScope(references, node, value) && comesFromOutside(references, method, value);
    });
  });
};
