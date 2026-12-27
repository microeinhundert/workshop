import { HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { staticString } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * Operators that compare two values for (in)equality.
 */
export const EQUALITY_OPERATORS = HashSet.make('!=', '!==', '==', '===');

/**
 * Whether a value spells a string statically, also inside parentheses and TypeScript wrappers: `'Ready'`,
 * `` `Ready` ``, `'Ready' as const`, `'Ready' satisfies Status`.
 */
export const isStaticStringValue = (node: ESTree.Node): boolean => {
  return Option.isSome(staticString(unwrapSyntax(node)));
};

/**
 * The operand an equality comparison tests against a static string (`'Ready'`, `` `Ready` ``, `'Ready' as const`), on
 * either side.
 */
export const comparedOperand = (node: ESTree.BinaryExpression): Option.Option<ESTree.Node> => {
  if (!HashSet.has(EQUALITY_OPERATORS, node.operator)) {
    return Option.none();
  }

  if (isStaticStringValue(node.right)) {
    return Option.some(node.left);
  }

  if (isStaticStringValue(node.left)) {
    return Option.some(node.right);
  }

  return Option.none();
};
