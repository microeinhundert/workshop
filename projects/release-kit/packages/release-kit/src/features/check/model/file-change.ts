import { Array, type Option, String } from 'effect';

/**
 * A file a pull request (or the commits since a release) changed, by its path relative to the repository root, with
 * its text before and after.
 */
export interface FileChange {
  /**
   * Its text after the change; none where the change deleted it, or where its content was not read.
   */
  readonly after: Option.Option<string>;
  /**
   * Its text before the change; none where the change created it, or where its content was not read.
   */
  readonly before: Option.Option<string>;
  readonly path: string;
}

/**
 * The name of a file, after its last slash.
 */
export const fileName = (path: string) => {
  return Array.lastNonEmpty(String.split(path, '/'));
};
