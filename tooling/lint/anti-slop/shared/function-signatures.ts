import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Functions and function types that declare parameters and a return type.
 */
export type FunctionSignature =
  | ESTree.ArrowFunctionExpression
  | ESTree.Function
  | ESTree.TSCallSignatureDeclaration
  | ESTree.TSConstructorType
  | ESTree.TSConstructSignatureDeclaration
  | ESTree.TSFunctionType
  | ESTree.TSMethodSignature;

/**
 * Visitor that applies one check to every kind of function and function type.
 */
export const functionSignatureVisitor = (check: (signature: FunctionSignature) => void) => {
  return {
    ArrowFunctionExpression: check,
    FunctionDeclaration: check,
    FunctionExpression: check,
    TSCallSignatureDeclaration: check,
    TSConstructorType: check,
    TSConstructSignatureDeclaration: check,
    TSDeclareFunction: check,
    TSEmptyBodyFunctionExpression: check,
    TSFunctionType: check,
    TSMethodSignature: check,
  };
};
