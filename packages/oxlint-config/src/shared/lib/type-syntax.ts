import { pipe, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { unwrapTypeParentheses } from './parentheses.ts';

/**
 * Whether a type is written the same as another one, ignoring whitespace and wrapping parentheses.
 */
export const typesHaveSameSyntax = (sourceText: string, left: ESTree.TSType, right: ESTree.TSType): boolean => {
  /**
   * Source text of a type without whitespace.
   */
  const normalizedText = (type: ESTree.TSType) => {
    const unwrapped = unwrapTypeParentheses(type);

    return pipe(sourceText, String.slice(unwrapped.start, unwrapped.end), String.replaceAll(/\s+/gu, ''));
  };

  return normalizedText(left) === normalizedText(right);
};
