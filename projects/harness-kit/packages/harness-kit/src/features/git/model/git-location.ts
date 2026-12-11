import { Option } from 'effect';

/**
 * Where a git command works: its folder, and the git dir and work tree it is pointed at, if any.
 */
export interface GitLocation {
  readonly folder: string;
  readonly gitDir: Option.Option<string>;
  readonly workTree: Option.Option<string>;
}

/**
 * The location of a folder, with no git dir or work tree pointed at.
 */
export const folderLocation = (folder: string): GitLocation => {
  return {
    folder,
    gitDir: Option.none(),
    workTree: Option.none(),
  };
};
