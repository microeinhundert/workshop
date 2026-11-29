import { Match } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Type inside any number of wrapping parentheses.
 */
export const unwrapTypeParentheses = (type: ESTree.TSType): ESTree.TSType => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSParenthesizedType', (parenthesized) => {
      return unwrapTypeParentheses(parenthesized.typeAnnotation);
    }),
    Match.orElse((unwrapped) => {
      return unwrapped;
    }),
  );
};
