import { Array, Function, Option, pipe, String } from 'effect';

import type { Layout } from '#src/features/config/model/repository-description.ts';

/**
 * A folder path without the slashes it may end in.
 */
const TRAILING_SLASHES = /\/+$/u;

/**
 * The glob segment that stands for any run of folders, none included.
 */
const ANY_FOLDERS = '**';

/**
 * Whether the text from a position on holds the pieces in order, the last at its end.
 */
const holdsInOrder = (text: string, from: number, pieces: readonly string[]): boolean => {
  return Array.matchLeft(pieces, {
    onEmpty: Function.constTrue,
    onNonEmpty: (head, tail) => {
      if (Array.isReadonlyArrayEmpty(tail)) {
        return text.length - head.length >= from && pipe(text, String.endsWith(head));
      }

      return Option.match(String.indexOf(text, head, from), {
        onNone: Function.constFalse,
        onSome: (found) => {
          return holdsInOrder(text, found + head.length, tail);
        },
      });
    },
  });
};

/**
 * Whether a folder name matches one segment of a glob, whose `*` stands for any part of the name.
 */
const matchesSegment = (segment: string, name: string): boolean => {
  return Array.matchLeft(String.split(segment, '*'), {
    onEmpty: Function.constFalse,
    onNonEmpty: (head, tail) => {
      if (Array.isReadonlyArrayEmpty(tail)) {
        return name === head;
      }

      return pipe(name, String.startsWith(head)) && holdsInOrder(name, head.length, tail);
    },
  });
};

/**
 * Whether the folder names match the segments of a glob, its `**` standing for any run of folders.
 */
const matchesSegments = (segments: readonly string[], names: readonly string[]): boolean => {
  return Array.matchLeft(segments, {
    onEmpty: () => {
      return Array.isReadonlyArrayEmpty(names);
    },
    onNonEmpty: (head, tail) => {
      if (head === ANY_FOLDERS) {
        // Any number of the first folder names, none to all, is the run of folders `**` stands for.
        return Array.some(Array.range(0, names.length), (dropped) => {
          return matchesSegments(tail, Array.drop(names, dropped));
        });
      }

      return Array.matchLeft(names, {
        onEmpty: Function.constFalse,
        onNonEmpty: (name, rest) => {
          return matchesSegment(head, name) && matchesSegments(tail, rest);
        },
      });
    },
  });
};

/**
 * Whether a folder relative to the root matches a glob of the layout, whose `*` stays within one folder name and whose
 * `**` spans folders.
 */
const matchesGlob = (glob: string, folder: string): boolean => {
  return matchesSegments(String.split(glob, '/'), String.split(folder, '/'));
};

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
 * Whether a workspace's folder, relative to the root, is one of the places the layout gives workspaces.
 */
export const isWorkspacePlace = (layout: Layout, folder: string): boolean => {
  return Array.some(workspacePlaces(layout), (glob) => {
    return matchesGlob(glob, folder);
  });
};
