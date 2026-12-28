import { Array, Option, pipe, String } from 'effect';

import { raisesOnlyActions } from '#src/features/check/model/action-raises.ts';
import { raisesOnlyDependencies } from '#src/features/check/model/dependency-raises.ts';
import type { FileChange } from '#src/features/check/model/file-change.ts';

/**
 * The names GitHub Actions reads a workflow from. Its folder does not count: a package may ship one.
 */
const WORKFLOW_FILE = /\.ya?ml$/u;

/**
 * Whether a file is the manifest of a workspace in one of the given folders, and not one a package ships as content,
 * such as a template's.
 */
const isWorkspaceManifest = (path: string, folders: readonly string[]) => {
  return Array.some(folders, (folder) => {
    // The root workspace's folder is `.`, which no changed path starts with.
    return path === String.replace(`${folder}/package.json`, /^\.\//u, '');
  });
};

/**
 * The character that stands in a text for bytes that are no text (U+FFFD): what they were cannot be told from it.
 */
const UNREADABLE = '\uFFFD';

/**
 * Whether a changed file's texts are needed to tell whether it is a dependency update, by its path and the folders of
 * the repository's workspaces.
 */
export const mayUpdateDependencies = (path: string, folders: readonly string[]) => {
  return isWorkspaceManifest(path, folders) || WORKFLOW_FILE.test(path);
};

/**
 * Whether a change is a dependency update, which releases nothing by itself: all it does is raise versions of
 * dependencies the manifest of a workspace already names, or of actions a workflow already uses. It is judged by what
 * changed, never by who changed it. A file the change adds or deletes, or whose bytes are no text, is none.
 */
export const isDependencyUpdate = ({ after, before, path }: FileChange, folders: readonly string[]) => {
  return Option.exists(Option.all([before, after]), ([old, current]) => {
    if (pipe(old, String.includes(UNREADABLE)) || pipe(current, String.includes(UNREADABLE))) {
      return false;
    }

    if (isWorkspaceManifest(path, folders)) {
      return raisesOnlyDependencies(old, current);
    }

    return WORKFLOW_FILE.test(path) && raisesOnlyActions(old, current);
  });
};
