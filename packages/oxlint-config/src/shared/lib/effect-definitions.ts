import type { ArrowFunctionExpression, Declaration, FunctionType, VariableDeclarator } from 'oxc-parser';

/**
 * A node that is a function by its kind.
 */
interface FunctionTyped {
  /**
   * One of the kinds of function oxc has.
   */
  readonly type: FunctionType;
}

/**
 * The function node of oxc: a function declaration or expression, or one signature of an overloaded function. oxc
 * names it `Function`, which `typescript/ban-types` reads as the global type, so it is picked from the declarations by
 * its kind.
 */
export type FunctionNode = Extract<Declaration, FunctionTyped>;

/**
 * A declaration of a name: a function declaration (one signature of an overloaded function, or its implementation) or a
 * variable declarator.
 */
export type Definition = FunctionNode | VariableDeclarator;

/**
 * A function written out in a module: an arrow function, or a function declaration or expression.
 */
export type WrittenFunction = ArrowFunctionExpression | FunctionNode;

/**
 * Whether a node is a function declaration: the implementation of a function, or one signature of an overloaded one
 * (`TSDeclareFunction`).
 */
export const isFunctionDeclaration = (node: { readonly type: string }): node is FunctionNode => {
  return node.type === 'FunctionDeclaration' || node.type === 'TSDeclareFunction';
};

/**
 * Whether a definition is one signature of an overloaded function.
 */
export const isDeclaredSignature = (definition: Definition): definition is FunctionNode => {
  return definition.type === 'TSDeclareFunction';
};
