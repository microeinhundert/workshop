import { Array, pipe, String } from 'effect';

import { groupValues } from '#src/shared/model/group-values.ts';

/**
 * A fenced code block: its lines between the fences.
 */
const FENCED_BLOCK = /^(`{3,})[^\n]*\n(?<code>[\s\S]*?)^\1\s*$/gmu;

/**
 * An inline code span of single backticks.
 */
const CODE_SPAN = /`(?<code>[^`\n]+)`/gu;

/**
 * The code a page holds: each line of its fenced code blocks and each of its inline code spans.
 */
export const codeTexts = (text: string): readonly string[] => {
  const blockLines = Array.flatMap(groupValues(text, FENCED_BLOCK, 'code'), (code) => {
    return pipe(code, String.split('\n'), Array.filter(String.isNonEmpty));
  });

  const prose = pipe(text, String.replaceAll(FENCED_BLOCK, ''));

  return [...blockLines, ...groupValues(prose, CODE_SPAN, 'code')];
};
