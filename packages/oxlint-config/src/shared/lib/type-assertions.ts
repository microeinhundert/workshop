import type { ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from './identifier-named.ts';

/**
 * TypeScript type assertion in either the `value as Type` or the `<Type>value` syntax.
 */
export type TypeAssertion = ESTree.TSAsExpression | ESTree.TSTypeAssertion;

/**
 * Whether a node is a type assertion in either syntax.
 */
export const isTypeAssertion = (node: ESTree.Node): node is TypeAssertion => {
  return node.type === 'TSAsExpression' || node.type === 'TSTypeAssertion';
};

/**
 * Whether an assertion is a `const` assertion, which narrows a literal instead of overriding its type.
 */
export const isConstAssertion = (assertion: TypeAssertion): boolean => {
  const { typeAnnotation } = assertion;

  return typeAnnotation.type === 'TSTypeReference' && isIdentifierNamed(typeAnnotation.typeName, 'const');
};
