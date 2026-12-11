import { Function, Option, pipe, String } from 'effect';

import type { Layout } from '#src/features/config/model/repository-description.ts';

/**
 * A folder path without the slashes it may end in.
 */
const TRAILING_SLASHES = /\/+$/u;

/**
 * The folder that holds the projects, relative to the root and with its trailing slash; none for a layout without
 * projects.
 */
const projectsPrefix = (layout: Layout): Option.Option<string> => {
  return Option.map(Option.fromUndefinedOr(layout.projects), ({ folder }) => {
    return `${pipe(folder, String.replace(TRAILING_SLASHES, ''))}/`;
  });
};

/**
 * The folder of a project relative to the repository root, with its trailing slash (`<projects folder>/<project>/`);
 * the project's name alone for a layout without projects, which has no project folders.
 */
export const projectFolder = (layout: Layout, project: string): string => {
  return `${Option.getOrElse(projectsPrefix(layout), Function.constant(''))}${project}/`;
};

/**
 * Whether a path relative to the repository root lies inside a project's folder.
 */
export const isInProject = (layout: Layout, file: string, project: string): boolean => {
  return Option.isSome(projectsPrefix(layout)) && pipe(file, String.startsWith(projectFolder(layout, project)));
};

/**
 * The project whose folder holds a path relative to the repository root, if any: the folder directly below the
 * projects folder that the path lies inside.
 */
export const projectOf = (layout: Layout, file: string): Option.Option<string> => {
  return pipe(
    projectsPrefix(layout),
    Option.filter((prefix) => {
      return pipe(file, String.startsWith(prefix));
    }),
    Option.flatMap((prefix) => {
      const rest = pipe(file, String.slice(prefix.length));

      return pipe(
        String.indexOf(rest, '/'),
        Option.filter((end) => {
          return end > 0;
        }),
        Option.map((end) => {
          return pipe(rest, String.slice(0, end));
        }),
      );
    }),
  );
};
