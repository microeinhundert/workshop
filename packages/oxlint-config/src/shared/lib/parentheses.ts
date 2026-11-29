import { Match } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Expression inside any number of wrapping parentheses.
 */
export const unwrapParentheses = (expression: ESTree.Expression): ESTree.Expression => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ParenthesizedExpression', (parenthesized) => {
      return unwrapParentheses(parenthesized.expression);
    }),
    Match.orElse((unwrapped) => {
      return unwrapped;
    }),
  );
};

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
