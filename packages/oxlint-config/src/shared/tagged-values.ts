import { Array, HashSet, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from './effect-source-scope.ts';
import { isIdentifierNamed } from './identifier-named.ts';
import { isMemberNamed } from './member-name.ts';

/**
 * Operators that compare two values for (in)equality.
 */
export const EQUALITY_OPERATORS = HashSet.make('!=', '!==', '==', '===');

/**
 * `Effect` error handlers that receive every failure, or every failure a predicate or filter admits, rather than one tag.
 */
const BROAD_EFFECT_CATCH_METHODS = HashSet.make('catch', 'catchEager', 'catchFilter', 'catchIf');

/**
 * Whether a node is a string literal.
 */
export const isStringLiteral = (node: ESTree.Node | null | undefined): node is ESTree.StringLiteral => {
  return node?.type === 'Literal' && Predicate.isString(node.value);
};

/**
 * Whether a node reads the `_tag` discriminator, as `value._tag` or `value['_tag']`.
 */
const isTagMember = (node: ESTree.Node): node is ESTree.MemberExpression => {
  return node.type === 'MemberExpression' && isMemberNamed(node, '_tag');
};

/**
 * The `_tag` read an expression makes, as `value._tag`, `value['_tag']` or `value?._tag`, also in parentheses.
 */
export const tagMemberOf = (node: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  if (node.type === 'ChainExpression' || node.type === 'ParenthesizedExpression') {
    return tagMemberOf(node.expression);
  }

  return Option.liftPredicate(node, isTagMember);
};

/**
 * The `_tag` read that an equality comparison tests against a string literal, on either side.
 */
export const tagMemberFromComparison = (node: ESTree.BinaryExpression): Option.Option<ESTree.MemberExpression> => {
  if (!HashSet.has(EQUALITY_OPERATORS, node.operator)) {
    return Option.none();
  }

  if (isStringLiteral(node.right)) {
    return tagMemberOf(node.left);
  }

  if (isStringLiteral(node.left)) {
    return tagMemberOf(node.right);
  }

  return Option.none();
};

/**
 * Whether a node calls one of the broad `Effect` catch handlers, such as `Effect.catch` or `Effect.catchIf`.
 */
const isBroadEffectCatchCall = (node: ESTree.Node | null): node is ESTree.CallExpression => {
  if (node?.type !== 'CallExpression' || node.callee.type !== 'MemberExpression' || node.callee.computed) {
    return false;
  }

  const { object, property } = node.callee;

  return (
    isIdentifierNamed(object, 'Effect') &&
    Option.exists(identifierName(property), (name) => {
      return HashSet.has(BROAD_EFFECT_CATCH_METHODS, name);
    })
  );
};

/**
 * Nearest function expression around a node; function declarations do not end the search.
 */
const enclosingFunctionExpression = (node: ESTree.Node): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return Option.none();
  }

  if (parent.type === 'ArrowFunctionExpression' || parent.type === 'FunctionExpression') {
    return Option.some(parent);
  }

  return enclosingFunctionExpression(parent);
};

/**
 * Whether a node sits in a handler passed to a broad `Effect` catch call.
 */
export const isInsideBroadEffectHandler = (node: ESTree.Node): boolean => {
  return Option.exists(enclosingFunctionExpression(node), (handler) => {
    const call = handler.parent;

    return (
      isBroadEffectCatchCall(call) &&
      Array.some(call.arguments, (argument) => {
        return argument === handler;
      })
    );
  });
};

/**
 * Whether a `_tag` read belongs to a nested `reason`, as in `error.reason._tag`.
 */
export const isReasonTagMember = (node: ESTree.MemberExpression): boolean => {
  return node.object.type === 'MemberExpression' && isMemberNamed(node.object, 'reason');
};

/**
 * Statically known key of an object property: a plain identifier key or a string literal key, computed or not.
 */
export const propertyName = (property: ESTree.ObjectProperty): Option.Option<string> => {
  if (!property.computed && property.key.type === 'Identifier') {
    return Option.some(property.key.name);
  }

  if (property.key.type === 'Literal' && Predicate.isString(property.key.value)) {
    return Option.some(property.key.value);
  }

  return Option.none();
};

/**
 * Whether the member a call reads is `Match.when` or `Match.not`.
 */
const isMatchWhenOrNot = (object: ESTree.Node, property: ESTree.Node): boolean => {
  return (
    isIdentifierNamed(object, 'Match') &&
    Option.exists(identifierName(property), (name) => {
      return Array.contains(['when', 'not'], name);
    })
  );
};

/**
 * Whether an object literal is a pattern passed to `Match.when` or `Match.not`.
 */
export const isMatchPatternObject = (node: ESTree.ObjectExpression): boolean => {
  const call = node.parent;

  if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression' || call.callee.computed) {
    return false;
  }

  const { object, property } = call.callee;

  const isPatternArgument = Array.some(call.arguments, (argument) => {
    return argument === node;
  });

  return isPatternArgument && isMatchWhenOrNot(object, property);
};
