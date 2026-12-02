import { Array, Function, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { nestsSearch } from '../../shared/lib/nested-searches.ts';
import { type GuardCall, guardCallOn, returnedExpression, soleParameter } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The combinators of a list of predicates that Effect documents for a list known only at run time.
 */
const LIST_COMBINATORS = ['Predicate.every', 'Predicate.some'];

/**
 * The combinators that join two predicates.
 */
const JOIN_COMBINATORS = ['Predicate.and', 'Predicate.or'];

/**
 * What a lambda is made of.
 */
type Kind = 'combine' | 'field' | 'negate';

/**
 * The operands of a chain of one logical operator, each through its parentheses.
 */
const operandsOf = (expression: ESTree.Expression, operator: ESTree.LogicalExpression['operator']): readonly ESTree.Expression[] => {
  const unwrapped = unwrapParentheses(expression);

  if (unwrapped.type !== 'LogicalExpression' || unwrapped.operator !== operator) {
    return [unwrapped];
  }

  return [...operandsOf(unwrapped.left, operator), ...operandsOf(unwrapped.right, operator)];
};

/**
 * The guard calls on the parameter that every operand of a chain is, or none when any operand is something else.
 */
const guardCalls = (context: Context, operands: readonly ESTree.Expression[], parameter: string): Option.Option<readonly GuardCall[]> => {
  return Option.all(
    Array.map(operands, (operand) => {
      return guardCallOn(context, operand, parameter);
    }),
  );
};

/**
 * What guard calls joined by an operator are: guards of the parameter itself or mixed with fields of it, which a chain
 * of `and`/`or` joins, or, only joined by `&&`, guards that each check a different field of the parameter, which
 * `Predicate.Struct` checks.
 */
const joinKind = (calls: readonly GuardCall[], operator: ESTree.LogicalExpression['operator']): Option.Option<Kind> => {
  const fields = Array.getSomes(
    Array.map(calls, ({ field }) => {
      return field;
    }),
  );

  const allFields = fields.length === calls.length;
  const areDistinct = Array.dedupe(fields).length === fields.length;

  return Match.value({
    allFields,
    areDistinct,
    hasFields: Array.isReadonlyArrayNonEmpty(fields),
    operator,
  }).pipe(
    Match.when(
      {
        allFields: true,
      },
      () => {
        return Option.liftPredicate<Kind>('field', () => {
          return areDistinct && operator === '&&';
        });
      },
    ),
    Match.orElse(Function.constant(Option.some<Kind>('combine'))),
  );
};

/**
 * Whether a guard call is applied to the parameter itself.
 */
const isOnParameter = ({ field }: GuardCall): boolean => {
  return Option.isNone(field);
};

/**
 * What the lambda is made of: a negated guard, guards joined by `&&` or `||`, or guards of different fields joined by `&&`.
 */
const kindOf = (context: Context, expression: ESTree.Expression, parameter: string): Option.Option<Kind> => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.discriminator('type')('UnaryExpression', ({ argument, operator }) => {
      return Option.liftPredicate<Kind>('negate', () => {
        return operator === '!' && Option.exists(guardCallOn(context, argument, parameter), isOnParameter);
      });
    }),
    Match.discriminator('type')('LogicalExpression', (logical) => {
      return Option.flatMap(guardCalls(context, operandsOf(logical, logical.operator), parameter), (calls) => {
        return joinKind(calls, logical.operator);
      });
    }),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * Whether a call is of `Predicate.every` or `Predicate.some` over an array literal.
 */
const isListOverLiteral = (references: References, node: ESTree.CallExpression): boolean => {
  const isListCombinator = isReferenceTo(references, node.callee, LIST_COMBINATORS);

  return isListCombinator && node.arguments[0]?.type === 'ArrayExpression';
};

/**
 * Whether an expression is a data-first call of `Predicate.and` or `Predicate.or` on two predicates.
 */
const isJoinCall = (references: References, expression: ESTree.Node): boolean => {
  if (expression.type !== 'CallExpression' || !Predicate.isTupleOf(expression.arguments, 2)) {
    return false;
  }

  return isReferenceTo(references, expression.callee, JOIN_COMBINATORS);
};

/**
 * Whether a call joins two predicates where the first is itself a join, as in `Predicate.or(Predicate.or(a, b), c)`.
 */
const isNestedJoin = (references: References, node: ESTree.CallExpression): boolean => {
  return (
    isJoinCall(references, node) &&
    Option.exists(Array.head(node.arguments), (first) => {
      return first.type !== 'SpreadElement' && isJoinCall(references, unwrapParentheses(first));
    })
  );
};

/**
 * The message for a call that has a combinator spelled out: a list over an array literal, or a join nested in a join.
 */
const callMessage = (references: References, node: ESTree.CallExpression): Option.Option<'list' | 'nested'> => {
  return Option.orElse(
    Option.liftPredicate<'list' | 'nested'>('list', () => {
      return isListOverLiteral(references, node);
    }),
    () => {
      return Option.liftPredicate<'list' | 'nested'>('nested', () => {
        return isNestedJoin(references, node);
      });
    },
  );
};

/**
 * Reports a call that spells out a combinator the pipe chain replaces.
 */
const reportCall = (context: Context, references: References, node: ESTree.CallExpression): void => {
  Option.match(callMessage(references, node), {
    onNone: Function.constVoid,
    onSome: (messageId) => {
      context.report({
        messageId,
        node,
      });
    },
  });
};

/**
 * Requires `Predicate.not`, `Predicate.and`, `Predicate.or` and `Predicate.Struct` for a lambda that only negates or joins
 * guards, a chain of `Predicate.and`/`or` for `Predicate.every`/`some` over an array literal, and a pipe chain for
 * `Predicate.and`/`or` nested in the first argument of another, and a predicate callback of `Array.some`, `Array.every`,
 * `Option.exists` or `Option.filter` whose logical body nests another `some`, `every` or `exists` call.
 */
export const preferPredicateCombinators = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
        if (nestsSearch(context.sourceCode, references, node)) {
          context.report({
            messageId: 'nestedSearch',
            node,
          });
        }

        const kind = Option.flatMap(soleParameter(node), (parameter) => {
          return Option.flatMap(returnedExpression(node), (expression) => {
            return kindOf(context, expression, parameter);
          });
        });

        Option.match(kind, {
          onNone: Function.constVoid,
          onSome: (messageId) => {
            context.report({
              messageId,
              node,
            });
          },
        });
      },
      CallExpression: (node) => {
        reportCall(context, references, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Predicate.not, and, or and Struct for lambdas that only combine guards, and and/or chains over an array of predicates.',
    },
    messages: {
      combine: 'This lambda only joins guards of its parameter. Join them with `pipe(first, Predicate.and(second))` or `Predicate.or` from `effect`.',
      field: 'This lambda only applies guards to fields of its parameter. Check the fields with `Predicate.Struct({ field: guard })` from `effect`.',
      list: 'Predicate.every and Predicate.some are for a list known only at run time. Chain a fixed set with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or`, which also keep refinement types.',
      negate: 'This lambda only negates a guard. Write `Predicate.not(guard)` from `effect`.',
      nested:
        'This nests `Predicate.and`/`or` in the first argument of another. Chain them with `pipe(first, Predicate.or(second), Predicate.or(third))`, each step keeping its own combinator (`pipe(a, Predicate.or(b), Predicate.and(c))` for `Predicate.and(Predicate.or(a, b), c)`).',
      nestedSearch:
        'This predicate joins checks with another `some`/`every`/`exists` nested in a logical expression. Name each check as a small predicate and join them with `pipe(first, Predicate.and(second))` or `Predicate.or`, or flatten the collection and search it once. A short guard that returns needs no helper: a check that does not take the element (a depth limit, a flag, a guard on another value) is an early return, `if (!guard) { return false; } return Array.some(…)`; otherwise write an early-return `if` per check, or `Boolean.some([first, second, third])` from `effect` for checks joined by `||` (`Boolean.every([…])` for `&&`) when each check is a `boolean` value (they take an `Iterable<boolean>`, so a string, number or object operand fails the type check, and they evaluate every one).',
    },
    type: 'suggestion',
  },
});
