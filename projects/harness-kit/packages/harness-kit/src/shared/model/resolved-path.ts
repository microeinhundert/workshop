import { normalizePath } from '@microeinhundert/harness-kit-shell-syntax';
import { pipe, String } from 'effect';

/**
 * A path made absolute against a folder and normalised, as the shell resolves it: `.` and empty segments dropped, `..`
 * climbing one folder and never past the root.
 */
export const resolvedPath = (folder: string, path: string) => {
  if (pipe(path, String.startsWith('/'))) {
    return normalizePath(path);
  }

  return normalizePath(`${folder}/${path}`);
};
