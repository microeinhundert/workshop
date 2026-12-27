import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, pipe, String } from 'effect';

import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * Whether a path is a Markdown or MDX document.
 */
export const isDocument = (path: string): boolean => {
  return pipe(path, String.endsWith('.md')) || pipe(path, String.endsWith('.mdx'));
};

/**
 * The documents a Check reads: the Markdown and MDX files among the repository's own.
 */
export const ownDocuments = (files: readonly TextFile[]): readonly TextFile[] => {
  return Array.filter(ownFiles(files), ({ path }) => {
    return isDocument(path);
  });
};
