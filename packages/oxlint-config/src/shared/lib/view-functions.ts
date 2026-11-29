import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from './effect-source-scope.ts';
import { isIdentifierNamed } from './identifier-named.ts';
import type { FunctionLike } from './local-definitions.ts';

/**
 * The name Effect UI fixes for the builders a view function takes first.
 */
export const BUILDERS = 'h';

/**
 * A name in CapitalCase: `Card`, `PageHeader`.
 */
export const CAPITAL_CASE = /^[A-Z]/u;

/**
 * Whether an expression is one view: a chain of builders started from `h` (`h.div.class(…).children(…)`) or a chain
 * started by a call of a CapitalCase function (`Card(h, …).children(…)`), also inside parentheses, a type assertion or
 * `satisfies`, and a conditional whose branches are both views (`busy ? Spinner(h) : h.span`).
 */
export const isView = (expression: ESTree.Node | null | undefined): boolean => {
  return Option.exists(Option.fromNullishOr(expression), (node) => {
    return Match.value(node).pipe(
      Match.discriminator('type')('CallExpression', (call) => {
        return (
          Option.exists(identifierName(call.callee), (name) => {
            return CAPITAL_CASE.test(name);
          }) || isView(call.callee)
        );
      }),
      Match.discriminator('type')('MemberExpression', (member) => {
        return isIdentifierNamed(member.object, BUILDERS) || isView(member.object);
      }),
      Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
        return isView(consequent) && isView(alternate);
      }),
      Match.discriminator('type')('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', (wrapper) => {
        return isView(wrapper.expression);
      }),
      Match.orElse(Function.constFalse),
    );
  });
};

/**
 * The argument of a statement that is a `return`.
 */
const returnArgument = (statement: ESTree.Node): readonly (ESTree.Node | null | undefined)[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', (returned) => {
      return [returned.argument];
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The expressions a function returns: its expression body, or the argument of each top-level `return` of its block.
 */
const returned = (fn: FunctionLike): readonly (ESTree.Node | null | undefined)[] => {
  return Match.value(fn.body).pipe(
    Match.when(Match.null, Function.constant([])),
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.flatMap(block.body, returnArgument);
    }),
    Match.orElse((expression) => {
      return [expression];
    }),
  );
};

/**
 * Whether there are expressions and each is a view.
 */
const areViews = (views: readonly (ESTree.Node | null | undefined)[]): boolean => {
  return Array.isReadonlyArrayNonEmpty(views) && Array.every(views, isView);
};

/**
 * Whether a function takes the builders `h` as its first parameter.
 */
export const takesBuildersFirst = (fn: FunctionLike): boolean => {
  return Option.exists(Array.head(fn.params), (first) => {
    return isIdentifierNamed(first, BUILDERS);
  });
};

/**
 * Whether a function takes the builders first and returns one view from every `return`.
 */
export const isViewFunction = (fn: FunctionLike): boolean => {
  const views = returned(fn);

  return takesBuildersFirst(fn) && areViews(views);
};
