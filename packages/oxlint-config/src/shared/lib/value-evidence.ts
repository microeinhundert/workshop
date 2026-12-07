import { Array } from 'effect';
import type { Variable } from 'vite-plus/lint/plugins';

/**
 * Whether a binding was already followed on the way to the current expression.
 */
export const isVisited = (visited: readonly Variable[], variable: Variable): boolean => {
  return Array.some(visited, (candidate) => {
    return candidate === variable;
  });
};
