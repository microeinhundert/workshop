import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, Function, Option, pipe, String } from 'effect';

import { vendoredSkillFolders } from '#src/features/docs/lib/spaced-yields.ts';

/**
 * The lock of the vendored skills, relative to the repository root, whose folders the documents Checks leave out.
 */
const SKILLS_LOCK = 'skills-lock.json';

/**
 * Whether a path is a Markdown or MDX document.
 */
export const isDocument = (path: string): boolean => {
  return pipe(path, String.endsWith('.md')) || pipe(path, String.endsWith('.mdx'));
};

/**
 * The files that are the repository's own to change: all but those in the folders of the skills `skills-lock.json`
 * vendors.
 */
export const ownFiles = (files: readonly TextFile[]): readonly TextFile[] => {
  const vendored = pipe(
    Array.findFirst(files, ({ path }) => {
      return path === SKILLS_LOCK;
    }),
    Option.match({
      onNone: Function.constant<readonly string[]>([]),
      onSome: ({ text }) => {
        return vendoredSkillFolders(text);
      },
    }),
  );

  return Array.filter(files, ({ path }) => {
    return !Array.some(vendored, (folder) => {
      return pipe(path, String.startsWith(folder));
    });
  });
};

/**
 * The documents a Check reads: the Markdown and MDX files among the repository's own.
 */
export const ownDocuments = (files: readonly TextFile[]): readonly TextFile[] => {
  return Array.filter(ownFiles(files), ({ path }) => {
    return isDocument(path);
  });
};
