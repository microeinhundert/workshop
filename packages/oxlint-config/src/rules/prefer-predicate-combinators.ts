import { Array, Function, HashSet, Match, Option } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedPath, packageImports, type PackageImports } from '../shared/module-imports.ts';
import { unwrapParentheses } from '../shared/parentheses.ts';
import { type GuardCall, guardCallOn, returnedExpression, soleParameter } from '../shared/predicate-lambdas.ts';

/**
 * The combinators of a list of predicates that Effect documents for a list known only at run time.
 */
const LIST_COMBINATORS = HashSet.make('Predicate.every', 'Predicate.some');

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
const isListOverLiteral = (imports: PackageImports, node: ESTree.CallExpression): boolean => {
  const isListCombinator = Option.exists(importedPath(imports, node.callee), (path) => {
    return HashSet.has(LIST_COMBINATORS, path);
  });

  return isListCombinator && node.arguments[0]?.type === 'ArrayExpression';
};

/**
 * Requires `Predicate.not`, `Predicate.and`, `Predicate.or` and `Predicate.Struct` for a lambda that only negates or joins
 * guards, and a chain of `Predicate.and`/`or` for `Predicate.every`/`some` over an array literal.
 */
export const preferPredicateCombinators = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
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
        if (isListOverLiteral(imports, node)) {
          context.report({
            messageId: 'list',
            node,
          });
        }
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
    },
    type: 'suggestion',
  },
});
