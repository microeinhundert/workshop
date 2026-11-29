import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { isReferenceTo, type References } from './references.ts';

/**
 * Operators that compare two values for (in)equality.
 */
export const EQUALITY_OPERATORS = HashSet.make('!=', '!==', '==', '===');

/**
 * `Effect` error handlers that receive every failure, or every failure a predicate or filter admits, rather than one tag.
 */
const BROAD_EFFECT_CATCH_METHODS = ['Effect.catch', 'Effect.catchEager', 'Effect.catchFilter', 'Effect.catchIf'];

/**
 * The `Match` functions that take a pattern.
 */
const MATCH_PATTERN_FUNCTIONS = ['Match.not', 'Match.when', 'Match.whenAnd', 'Match.whenOr'];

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

  if (parent.type === 'ArrowFunctionExpression' || parent.type === 'FunctionExpression') {
    return Option.some(parent);
  }

  return enclosingFunctionExpression(parent);
};

/**
 * Whether a node sits in a handler passed to a broad `Effect` catch call.
 */
export const isInsideBroadEffectHandler = (references: References, node: ESTree.Node): boolean => {
  return Option.exists(enclosingFunctionExpression(node), (handler) => {
    const call = handler.parent;

    return (
      isBroadEffectCatchCall(references, call) &&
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
 * Whether a node is a Match pattern argument or a property value or element nested in one.
 */
const isPatternPart = (references: References, node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      const isPatternArgument = Array.some(call.arguments, (argument) => {
        return argument === node;
      });

      return isPatternArgument && isReferenceTo(references, call.callee, MATCH_PATTERN_FUNCTIONS);
    }),
    Match.discriminator('type')('Property', (property) => {
      return property.value === node && isPatternPart(references, property.parent);
    }),
    Match.discriminator('type')('ObjectExpression', (object) => {
      return isPatternPart(references, object);
    }),
    Match.discriminator('type')('ArrayExpression', (array) => {
      return isPatternPart(references, array);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object literal is a pattern passed to `Match.when`, `Match.whenOr`, `Match.whenAnd` or `Match.not`, as
 * the argument itself or nested in it through object properties and tuple elements (`{ reason: { _tag: 'Timeout' } }`).
 */
export const isMatchPatternObject = (references: References, node: ESTree.ObjectExpression): boolean => {
  return isPatternPart(references, node);
};
