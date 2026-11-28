import { Array, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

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
 * started by a call of a CapitalCase function (`Card(h, …).children(…)`).
 */
export const isView = (expression: ESTree.Node | null | undefined): boolean => {
  return Option.exists(Option.fromNullishOr(expression), (node) => {
    return Match.value(node).pipe(
      Match.discriminator('type')('CallExpression', (call) => {
        return (call.callee.type === 'Identifier' && CAPITAL_CASE.test(call.callee.name)) || isView(call.callee);
      }),
      Match.discriminator('type')('MemberExpression', (member) => {
        return (member.object.type === 'Identifier' && member.object.name === BUILDERS) || isView(member.object);
      }),
      Match.orElse(() => {
        return false;
      }),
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
    Match.orElse(() => {
      return [];
    }),
  );
};

/**
 * The expressions a function returns: its expression body, or the argument of each top-level `return` of its block.
 */
const returned = (fn: FunctionLike): readonly (ESTree.Node | null | undefined)[] => {
  return Match.value(fn.body).pipe(
    Match.when(Match.null, () => {
      return [];
    }),
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.flatMap(block.body, returnArgument);
    }),
    Match.orElse((expression) => {
      return [expression];
    }),
  );
};

/**
 * Whether a function takes the builders first and returns one view from every `return`.
 */
export const isViewFunction = (fn: FunctionLike): boolean => {
  const [first] = fn.params;
  const views = returned(fn);

  return first?.type === 'Identifier' && first.name === BUILDERS && Array.isReadonlyArrayNonEmpty(views) && Array.every(views, isView);
};
