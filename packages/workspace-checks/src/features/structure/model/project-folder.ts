import { Option, pipe, String } from 'effect';

/**
 * The folder every project lives in, one folder per project below it.
 */
export const PROJECTS_FOLDER = 'projects';

/**
 * A path inside a project's folder, which names the project.
 */
const PROJECT_PATH = /^projects\/(?<project>[^/]+)\//u;

/**
 * The folder of a project relative to the repository root, with its trailing slash (`projects/<project>/`).
 */
export const projectFolder = (project: string): string => {
  return `${PROJECTS_FOLDER}/${project}/`;
};

/**
 * Whether a path relative to the repository root lies inside a project's folder.
 */
export const isInProject = (file: string, project: string): boolean => {
  return pipe(file, String.startsWith(projectFolder(project)));
};

/**
 * The project whose folder holds a path relative to the repository root, if any.
 */
export const projectOf = (file: string): Option.Option<string> => {
  return pipe(
    file,
    String.match(PROJECT_PATH),
    Option.flatMapNullishOr((match) => {
      return match.groups?.project;
    }),
  );
};
