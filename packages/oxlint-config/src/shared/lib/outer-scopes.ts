import { Array, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from './called-definition.ts';
import { holdsNode } from './child-nodes.ts';
import { stableConstInitializer } from './local-definitions.ts';
import { ancestorsBelowProgram } from './node-ancestors.ts';
import { type IdentifierNode, isNodeOfType, listContainsNode } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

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
 * Whether a value is read from a binding that a function does not declare, neither as a parameter nor in its body.
 */
export const comesFromOutside = (references: References, fn: ESTree.Node, value: ESTree.Node): boolean => {
  return pipe(
    readIdentifier(value),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists(({ defs }) => {
      return !Array.some(defs, ({ name }) => {
        return listContainsNode(ancestorsBelowProgram(name), fn);
      });
    }),
  );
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
 * Whether a call names the tag of a scope with a value a function reads from outside itself:
 * `Effect.provideService(Scope.Scope, scope)`, `Context.make(Scope.Scope, scope)`.
 */
const pairsOuterScope = (references: References, fn: ESTree.Node, call: ESTree.CallExpression): boolean => {
  const namesScope = Array.some(call.arguments, (argument) => {
    return isReferenceTo(references, argument, ['Scope.Scope']);
  });

  if (!namesScope) {
    return false;
  }

  return Option.exists(Array.last(call.arguments), (value) => {
    return comesFromOutside(references, fn, value);
  });
};

/**
 * Whether a context that a function provides holds a scope from outside it: a captured context
 * ({@link isCapturedContext}), or one that is made of such a scope.
 */
const holdsOuterScope = (references: References, fn: ESTree.Node, context: ESTree.Node): boolean => {
  if (isCapturedContext(references, context)) {
    return comesFromOutside(references, fn, context);
  }

  return holdsNode(writtenValue(references.sourceCode, context), references.sourceCode.visitorKeys, (node) => {
    return isNodeOfType('CallExpression')(node) && pairsOuterScope(references, fn, node);
  });
};

/**
 * Whether a function provides a scope that is not its caller's: one it reads from outside itself, as that of the layer
 * that makes the service. A scope it opens itself or takes as a parameter is not.
 */
export const providesOuterScope = (references: References, fn: ESTree.Node): boolean => {
  return holdsNode(fn, references.sourceCode.visitorKeys, (node) => {
    if (node.type !== 'CallExpression') {
      return false;
    }

    if (isReferenceTo(references, node.callee, ['Effect.provideService'])) {
      return pairsOuterScope(references, fn, node);
    }

    return Option.exists(Array.last(node.arguments), (value) => {
      if (isReferenceTo(references, node.callee, ['Scope.provide'])) {
        return comesFromOutside(references, fn, value);
      }

      return isReferenceTo(references, node.callee, ['Effect.provide', 'Effect.provideContext']) && holdsOuterScope(references, fn, value);
    });
  });
};
