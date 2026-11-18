import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Expression inside any number of wrapping parentheses.
 */
export const unwrapParentheses = (expression: ESTree.Expression): ESTree.Expression => {
  if (expression.type !== 'ParenthesizedExpression') {
    return expression;
  }

  return unwrapParentheses(expression.expression);
};
