import { Option } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { resolveExpressionBinding } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer, isAmongVariables, isReassigned } from './variable-bindings.ts';

/**
 * The bindings a reducer's accumulator parameter declares: one for a plain parameter, one per name for a destructured
 * one (`({ links }, line) => …`).
 */
export type Accumulator = readonly Variable[];

/**
 * Search along `const` aliases for the accumulator; bindings already visited end the search.
 */
interface AccumulatorSearch {
  readonly accumulator: Accumulator;
  readonly visited: readonly Variable[];
}

/**
 * The expression a member chain starts from: `walk` for `walk.links.items`.
 */
export const memberRoot = (node: ESTree.Argument): ESTree.Argument => {
  const expression = unwrapSyntax(node);

  if (expression.type !== 'MemberExpression') {
    return expression;
  }

  return memberRoot(expression.object);
};

/**
 * Whether an expression names the accumulator, directly or through never-reassigned `const` aliases.
 */
const reachesAccumulator = (sourceCode: SourceCode, node: ESTree.Argument, search: AccumulatorSearch): boolean => {
  const variable = Option.filter(resolveExpressionBinding(sourceCode, node), (candidate) => {
    return !isAmongVariables(search.visited, candidate);
  });

  if (Option.isNone(variable)) {
    return false;
  }

  if (isAmongVariables(search.accumulator, variable.value)) {
    return true;
  }

  if (isReassigned(variable.value)) {
    return false;
  }

  return Option.exists(constInitializer(variable.value), (initializer) => {
    return reachesAccumulator(sourceCode, initializer, {
      accumulator: search.accumulator,
      visited: [...search.visited, variable.value],
    });
  });
};

/**
 * Whether an expression refers to the reducer's accumulator.
 */
export const referencesAccumulator = (sourceCode: SourceCode, node: ESTree.Argument, accumulator: Accumulator): boolean => {
  return reachesAccumulator(sourceCode, node, {
    accumulator,
    visited: [],
  });
};
