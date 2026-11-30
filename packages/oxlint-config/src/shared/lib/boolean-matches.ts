import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { pipeline } from './pipelines.ts';
import { isReferenceTo, type References } from './references.ts';
import { unwrapParentheses } from './typed-wrappers.ts';

/**
 * The call that starts a matcher on a value: `Match.value(value)`.
 */
const MATCH_VALUE = ['Match.value'];

/**
 * The call that closes a matcher with a fallback: `Match.orElse(onNone)`.
 */
const MATCH_OR_ELSE = ['Match.orElse'];

/**
 * The call that adds a case to a matcher: `Match.when(pattern, onMatch)`.
 */
const MATCH_WHEN = ['Match.when'];

/**
 * The binary operators whose result is a boolean.
 */
const BOOLEAN_OPERATORS = HashSet.make('!=', '!==', '<', '<=', '==', '===', '>', '>=', 'in', 'instanceof');

/**
 * The `is…` functions of `effect` that are data-last duals: called with one argument they return a predicate
 * (`Predicate.isTagged('A')`, `Number.isLessThan(2)`), with two a boolean.
 */
const DATA_LAST_DUALS = HashSet.make('isGreaterThan', 'isGreaterThanOrEqualTo', 'isLessThan', 'isLessThanOrEqualTo', 'isSubset', 'isTagged', 'isTupleOf', 'isTupleOfAtLeast');

/**
 * Whether a call is `Owner.is…(value)` that returns a boolean: the name has letters after `is`, the call has an argument,
 * the owner is not `Schema` (whose `is…` return guards and filters) and the call is not a data-last dual given only its
 * first argument.
 */
const isGuardCall = (call: ESTree.CallExpression): boolean => {
  const { callee } = call;

  if (callee.type !== 'MemberExpression' || call.arguments.length === 0) {
    return false;
  }

  if (callee.object.type === 'Identifier' && callee.object.name === 'Schema') {
    return false;
  }

  return Option.exists(memberName(callee), (name) => {
    if (call.arguments.length === 1 && HashSet.has(DATA_LAST_DUALS, name)) {
      return false;
    }

    return /^is[A-Za-z]/u.test(name);
  });
};

/**
 * Whether an expression is a boolean as written: a comparison, a `!`, a logical expression of booleans, a boolean
 * literal or a call of a guard named `is…` on an owner (`Predicate.isString(value)`, `Option.isSome(value)`).
 */
export const isBooleanExpression = (expression: ESTree.Node): boolean => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.discriminator('type')('BinaryExpression', ({ operator }) => {
      return HashSet.has(BOOLEAN_OPERATORS, operator);
    }),
    Match.discriminator('type')('UnaryExpression', ({ operator }) => {
      return operator === '!';
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return isBooleanExpression(left) && isBooleanExpression(right);
    }),
    Match.discriminator('type')('Literal', ({ value }) => {
      return Predicate.isBoolean(value);
    }),
    Match.discriminator('type')('CallExpression', isGuardCall),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a boolean literal.
 */
const isBooleanLiteral = (node: ESTree.Node): boolean => {
  return node.type === 'Literal' && Predicate.isBoolean(node.value);
};

/**
 * Whether a pipeline step is a case: `Match.when(pattern, …)`.
 */
const isCase = (references: References, step: ESTree.Node): boolean => {
  return step.type === 'CallExpression' && isReferenceTo(references, step.callee, MATCH_WHEN);
};

/**
 * Whether a pipeline step is a case on a boolean: `Match.when(true, …)` or `Match.when(false, …)`.
 */
const isBooleanCase = (references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression' || !isReferenceTo(references, step.callee, MATCH_WHEN)) {
    return false;
  }

  return Option.exists(Array.head(step.arguments), isBooleanLiteral);
};

/**
 * Whether the cases of a pipeline are all on booleans, and there is one: a matcher that also has a case on `null` or a
 * string is choosing among more than two values.
 */
const casesOnBooleans = (references: References, steps: readonly ESTree.Node[]): boolean => {
  const cases = Array.filter(steps, (step) => {
    return isCase(references, step);
  });

  return (
    Array.isReadonlyArrayNonEmpty(cases) &&
    Array.every(cases, (step) => {
      return isBooleanCase(references, step);
    })
  );
};

/**
 * Whether the start of a matcher is a `Match.value` of a boolean expression.
 */
const matchesBooleanValue = (references: References, source: ESTree.Node): boolean => {
  if (source.type !== 'CallExpression' || !isReferenceTo(references, source.callee, MATCH_VALUE)) {
    return false;
  }

  return Option.exists(Array.head(source.arguments), isBooleanExpression);
};

/**
 * Whether a pipeline step closes the matcher with `Match.orElse`.
 */
const isFallback = (references: References, step: ESTree.Node | undefined): boolean => {
  return step?.type === 'CallExpression' && isReferenceTo(references, step.callee, MATCH_OR_ELSE);
};

/**
 * Whether a call is a matcher on a boolean that ends in `Match.orElse`: `Match.value(a === b).pipe(…, Match.orElse(…))`, or
 * a pipeline from `Match.value(value)` with a `Match.when(true, …)` or `Match.when(false, …)` case. A boolean has two
 * cases, which an `if` with an early return says without the matcher.
 */
export const isBooleanMatch = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeline(references, call), ({ source, steps }) => {
    if (!isFallback(references, Array.last(steps).pipe(Option.getOrUndefined))) {
      return false;
    }

    return matchesBooleanValue(references, source) || casesOnBooleans(references, steps);
  });
};
