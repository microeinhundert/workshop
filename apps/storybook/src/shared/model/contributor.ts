import { Array, pipe, String } from 'effect';

/**
 * Where a contributor's stories lie, as Storybook reads it, and what their titles start with.
 */
interface ContributorStories {
  readonly directory: string;
  readonly files: string;
  readonly titlePrefix: string;
}

/**
 * Every story beside a part.
 */
const STORY_FILES = '**/*.stories.tsx';

/**
 * A folder's name as a reader's heading has it: `remote-control` is `Remote control`.
 */
const headingOf = (folder: string): string => {
  return pipe(folder, String.replaceAll('-', ' '), String.capitalize);
};

/**
 * What the titles of a contributor's stories start with, given its folder: its project and its workspace, or the
 * workspace alone where it belongs to no project. The names are read from the folders and never written.
 */
const titlePrefixOf = (folder: string): string => {
  const parts = pipe(folder, String.split('/'));
  const [projects, project] = Array.takeRight(parts, 4);
  const workspace = Array.takeRight(parts, 1);

  if (projects !== 'projects') {
    return pipe(workspace, Array.map(headingOf), Array.join('/'));
  }

  return pipe(Array.fromNullishOr(project), Array.appendAll(workspace), Array.map(headingOf), Array.join('/'));
};

/**
 * The stories of the contributor in a folder; `source` is the way from the configuration of the Storybook to its
 * `src/`.
 */
export const contributorStories = (folder: string, source: string): ContributorStories => {
  return {
    directory: source,
    files: STORY_FILES,
    titlePrefix: titlePrefixOf(folder),
  };
};
