import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, pipe, String } from 'effect';

import { isChangeset } from '#src/shared/lib/changesets.ts';
import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * Whether a path is a Markdown or MDX document.
 */
export const isDocument = (path: string): boolean => {
  return pipe(path, String.endsWith('.md')) || pipe(path, String.endsWith('.mdx'));
};

/**
 * Whether a path is a changelog, which a release tool writes, or a changeset, which becomes an entry of one.
 */
export const isChangelog = (path: string): boolean => {
  if (isChangeset(path)) {
    return true;
  }

  return path === 'CHANGELOG.md' || pipe(path, String.endsWith('/CHANGELOG.md'));
};

/**
 * The documents a Check reads: the Markdown and MDX files among the repository's own.
 */
export const ownDocuments = (files: readonly TextFile[]): readonly TextFile[] => {
  return Array.filter(ownFiles(files), ({ path }) => {
    return isDocument(path);
  });
};
