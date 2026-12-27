// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, String } from 'effect';

import type { FillWord } from '#src/features/project-tool/model/project-tool.ts';

/**
 * The placeholder of a formatter's command that stands for the edited file.
 */
export const FILE_PLACEHOLDER = '{file}';

/**
 * Fills a word of a formatter's command: each `{file}` in it is the given file.
 */
export const fillFile = (file: string): FillWord => {
  return (word) => {
    return Array.of(String.replaceAll(word, FILE_PLACEHOLDER, file));
  };
};
