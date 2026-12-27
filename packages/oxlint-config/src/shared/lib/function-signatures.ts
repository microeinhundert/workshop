import { Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isRuntimeFunction } from './node-types.ts';

/**
 * Functions and function types that declare parameters and a return type.
 */
export type FunctionSignature = ESTree.ArrowFunctionExpression | ESTree.Function | ESTree.TSCallSignatureDeclaration | ESTree.TSConstructorType | ESTree.TSConstructSignatureDeclaration | ESTree.TSFunctionType | ESTree.TSMethodSignature;

/**
 * The annotated return type of a function expression or declaration.
 */
export const annotatedReturnType = (value: ESTree.Node): Option.Option<ESTree.TSType> => {
  return pipe(
    Option.liftPredicate(value, isRuntimeFunction),
    Option.flatMapNullishOr(({ returnType }) => {
      return returnType?.typeAnnotation;
    }),
  );
};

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
