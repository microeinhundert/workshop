import { Array, Function, Match, Option } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { type Absence, absenceOf, callOf, type ObjectTypeof, objectTypeofOf } from './predicate-guards.ts';
import { unwrapParentheses } from './typed-wrappers.ts';

/**
 * The guards a loose or strict comparison with an absent value can stand for in a pair.
 */
const NULL_OR_UNDEFINED = ['isNull', 'isUndefined'];

/**
 * The binary expression an operand of a logical expression is, through parentheses.
 */
const asBinary = (expression: ESTree.Expression): Option.Option<ESTree.BinaryExpression> => {
  return Option.liftPredicate(unwrapParentheses(expression), (unwrapped): unwrapped is ESTree.BinaryExpression => {
    return unwrapped.type === 'BinaryExpression';
  });
};

/**
 * Whether two comparisons are of the same value with different guards.
 */
const areCounterparts = (first: Absence, second: Absence): boolean => {
  return first.subject === second.subject && first.guard !== second.guard;
};

/**
 * Whether two comparisons with absent values together say nullish: the same value is compared with `null` and with
 * `undefined`, both strictly and both for (`||`) or both against (`&&`).
 */
const isNullishPair = (first: Absence, second: Absence, isAnd: boolean): boolean => {
  return (
    areCounterparts(first, second) &&
    Array.every([first, second], ({ guard, holds }) => {
      return holds === !isAnd && Array.contains(NULL_OR_UNDEFINED, guard);
    })
  );
};

/**
 * Whether a `typeof` comparison and a comparison with an absent value are of the same value and hold alike.
 */
const isSameCheck = (typed: ObjectTypeof, absence: Absence, isAnd: boolean): boolean => {
  return typed.subject === absence.subject && typed.holds === isAnd;
};

/**
 * Whether a comparison is with `null` and holds the opposite way.
 */
const isNullAbsence = (absence: Absence, isAnd: boolean): boolean => {
  return absence.guard === 'isNull' && absence.holds === !isAnd;
};

/**
 * Whether a `typeof` comparison against `object` and a comparison with `null` together say object-or-array.
 */
const isObjectProbe = (typed: ObjectTypeof, absence: Absence, isAnd: boolean): boolean => {
  return isSameCheck(typed, absence, isAnd) && isNullAbsence(absence, isAnd);
};

/**
 * The guard of a pair that says nullish: the negated one for `&&` of two `!==` comparisons.
 */
const nullishCall = (isAnd: boolean): string => {
  return Match.value(isAnd).pipe(Match.when(true, Function.constant('Predicate.isNotNullish')), Match.orElse(Function.constant('Predicate.isNullish')));
};

/**
 * Whether the operands of a logical expression compare one value with `null` and with `undefined`.
 */
const isNullishOperands = (context: Context, operands: Option.Option<readonly [ESTree.BinaryExpression, ESTree.BinaryExpression]>, isAnd: boolean): boolean => {
  return Option.exists(
    Option.flatMap(operands, ([left, right]) => {
      return Option.all([absenceOf(context, left), absenceOf(context, right)]);
    }),
    ([first, second]) => {
      return isNullishPair(first, second, isAnd);
    },
  );
};

/**
 * Whether the operands of a logical expression are a `typeof` comparison against `object` and a comparison with `null`.
 */
const isObjectOperands = (context: Context, operands: Option.Option<readonly [ESTree.BinaryExpression, ESTree.BinaryExpression]>, isAnd: boolean): boolean => {
  return Option.exists(
    Option.flatMap(operands, ([left, right]) => {
      return Option.firstSomeOf([Option.all([objectTypeofOf(context, left), absenceOf(context, right)]), Option.all([objectTypeofOf(context, right), absenceOf(context, left)])]);
    }),
    ([typed, absence]) => {
      return isObjectProbe(typed, absence, isAnd);
    },
  );
};

/**
 * The guard that both operands of a logical expression together stand for: `x === null || x === undefined`,
 * `x !== null && x !== undefined` and `typeof x === 'object' && x !== null`, in either order.
 */
export const pairedGuard = (context: Context, node: ESTree.LogicalExpression): Option.Option<string> => {
  const isAnd = node.operator === '&&';
  const operands = Option.all([asBinary(node.left), asBinary(node.right)]);

  return Match.value({
    isNullish: isNullishOperands(context, operands, isAnd),
    isObject: isObjectOperands(context, operands, isAnd),
  }).pipe(
    Match.when(
      {
        isNullish: true,
      },
      () => {
        return Option.some(nullishCall(isAnd));
      },
    ),
    Match.when(
      {
        isObject: true,
      },
      () => {
        return Option.some(callOf('isObjectOrArray', isAnd));
      },
    ),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * Whether a binary expression is one half of a pair a logical expression reports as a whole.
 */
export const isPairHalf = (context: Context, node: ESTree.BinaryExpression): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('LogicalExpression', (logical) => {
      return Option.isSome(pairedGuard(context, logical));
    }),
    Match.orElse(Function.constFalse),
  );
};
