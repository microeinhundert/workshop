import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Option, pipe, String } from 'effect';

import type { Layout } from '#src/features/config/model/repository-description.ts';

/**
 * A folder path without the slashes it may end in.
 */
const TRAILING_SLASHES = /\/+$/u;

/**
 * The globs of the places a workspace may sit in, relative to the root: the shared ones, then each one inside a
 * project's folder.
 */
export const workspacePlaces = (layout: Layout): readonly string[] => {
  const inProjects = Option.match(Option.fromUndefinedOr(layout.projects), {
    onNone: Array.empty<string>,
    onSome: ({ folder, globs }) => {
      const projectsFolder = pipe(folder, String.replace(TRAILING_SLASHES, ''));

      return Array.map(globs, (glob) => {
        return `${projectsFolder}/*/${glob}`;
      });
    },
  });

  return [...layout.shared, ...inProjects];
};

/**
 * Whether a workspace's folder, relative to the root, is one of the places the layout gives workspaces, by Effect's
 * `Glob` syntax (`*` and `?` within one folder name, `**` across folders, `[…]` classes and `{a,b}` alternatives).
 */
export const isWorkspacePlace = (layout: Layout, folder: string): boolean => {
  return matchesAnyGlob(workspacePlaces(layout))(folder);
};
