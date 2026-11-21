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

/**
 * Type inside any number of wrapping parentheses.
 */
export const unwrapTypeParentheses = (type: ESTree.TSType): ESTree.TSType => {
  if (type.type !== 'TSParenthesizedType') {
    return type;
  }

  return unwrapTypeParentheses(type.typeAnnotation);
};
