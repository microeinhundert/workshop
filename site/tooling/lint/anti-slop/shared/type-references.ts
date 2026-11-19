import { Array, HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { hasVisibleTypeBinding } from './type-alias-resolution.ts';
import type { TypeEnvironment } from './type-environment.ts';

/**
 * Global utility types the dictionary rules understand, unless a local declaration shadows them.
 */
const BUILT_INS = HashSet.make('NonNullable', 'Omit', 'Partial', 'Pick', 'PropertyKey', 'Readonly', 'Record', 'Required');

/**
 * Built-in wrappers that keep the dictionary and value structure of their first type argument.
 */
const TRANSPARENT_WRAPPERS = HashSet.make('NonNullable', 'Partial', 'Readonly', 'Required');

/**
 * Name of a type reference, when it is a plain identifier rather than a qualified name.
 */
export const typeReferenceName = (reference: ESTree.TSTypeReference): Option.Option<string> => {
  if (reference.typeName.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(reference.typeName.name);
};

/**
 * Type argument at a position of a type reference.
 */
export const typeArgument = (reference: ESTree.TSTypeReference, index: number): Option.Option<ESTree.TSType> => {
  return Array.get(reference.typeArguments?.params ?? [], index);
};

/**
 * Whether a name refers to the global utility type at this use, not to a local declaration that shadows it.
 */
export const isBuiltIn = (name: string, use: ESTree.Node, environment: TypeEnvironment): boolean => {
  return HashSet.has(BUILT_INS, name) && !hasVisibleTypeBinding(name, use, environment.typeAliases);
};

/**
 * Whether a reference names a built-in wrapper that keeps the structure of its first type argument.
 */
export const isTransparentWrapper = (name: string, reference: ESTree.TSTypeReference, environment: TypeEnvironment): boolean => {
  return HashSet.has(TRANSPARENT_WRAPPERS, name) && isBuiltIn(name, reference, environment);
};

/**
 * Type inside parentheses and `readonly` operators, which change neither its keys nor its values.
 */
export const unwrapTransparentType = (type: ESTree.TSType): ESTree.TSType => {
  if (type.type === 'TSParenthesizedType') {
    return unwrapTransparentType(type.typeAnnotation);
  }

  if (type.type === 'TSTypeOperator' && type.operator === 'readonly') {
    return unwrapTransparentType(type.typeAnnotation);
  }

  return type;
};
