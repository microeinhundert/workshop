import { Array, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { boundIdentifier } from '../function-names.ts';
import { isFunctionLike } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';

/**
 * `Effect` error handlers that receive every failure, or every
 * failure a predicate or filter admits, rather than one tag.
 */
export const BROAD_EFFECT_CATCH_METHODS = ['Effect.catch', 'Effect.catchEager', 'Effect.catchFilter', 'Effect.catchIf'];

/**
 * Whether a node calls one of the broad `Effect` catch handlers, such as `Effect.catch` or `Effect.catchIf`.
 */
const isBroadEffectCatchCall = (references: References, node: ESTree.Node | null): node is ESTree.CallExpression => {
  return node?.type === 'CallExpression' && isReferenceTo(references, node.callee, BROAD_EFFECT_CATCH_METHODS);
};

/**
 * Nearest function expression around a node; function declarations do not end the search.
 */
const enclosingFunctionExpression = (node: ESTree.Node): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return Option.none();
  }

  return Match.value(parent).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (found) => {
      return Option.some<ESTree.ArrowFunctionExpression | ESTree.Function>(found);
    }),
    Match.orElse(enclosingFunctionExpression),
  );
};

/**
 * Whether a function is a handler passed to a broad `Effect` catch call.
 */
const isBroadEffectHandler = (references: References, handler: ESTree.ArrowFunctionExpression | ESTree.Function): boolean => {
  const call = handler.parent;

  return (
    isBroadEffectCatchCall(references, call) &&
    Array.some(call.arguments, (argument) => {
      return argument === handler;
    })
  );
};

/**
 * Whether an identifier is an argument of a broad `Effect` catch call.
 */
const isBroadCatchArgument = (references: References, identifier: ESTree.Node): boolean => {
  const call = identifier.parent;

  if (!isBroadEffectCatchCall(references, call)) {
    return false;
  }

  return Array.some(call.arguments, (argument) => {
    return argument === identifier;
  });
};

/**
 * Whether a function is bound to a name (a declaration, or the `const` it initialises) that some broad `Effect` catch
 * call takes as an argument, as `Effect.catchIf(isTimeout, …)`.
 */
const isNamedBroadEffectHandler = (references: References, handler: ESTree.Node): boolean => {
  const variable = Option.flatMap(boundIdentifier(handler), (identifier) => {
    return resolveVariable(references.sourceCode, identifier);
  });

  return Option.exists(variable, ({ references: uses }) => {
    return Array.some(uses, ({ identifier }) => {
      return isBroadCatchArgument(references, identifier);
    });
  });
};

/**
 * The functions around a node, innermost first, function declarations included.
 */
const enclosingFunctions = (node: ESTree.Node): readonly ESTree.Node[] => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return [];
  }

  if (isFunctionLike(parent)) {
    return [parent, ...enclosingFunctions(parent)];
  }

  return enclosingFunctions(parent);
};

/**
 * Whether a node sits in a handler passed to a broad `Effect` catch call, directly or
 * in a callback nested inside it, such as the `Effect.gen` body a handler returns.
 */
export const isInsideBroadEffectHandler = (references: References, node: ESTree.Node): boolean => {
  const inHandlerExpression = Option.exists(enclosingFunctionExpression(node), (handler) => {
    return isBroadEffectHandler(references, handler) || isInsideBroadEffectHandler(references, handler);
  });

  if (inHandlerExpression) {
    return true;
  }

  return Array.some(enclosingFunctions(node), (fn) => {
    return isNamedBroadEffectHandler(references, fn);
  });
};
