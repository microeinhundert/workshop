import { Option } from 'effect';

/**
 * Where a git command works: the folder it runs in (after `-C`), and the git dir and work tree it was pointed at
 * (`--git-dir`, `--work-tree`, `GIT_DIR`, `GIT_WORK_TREE`), all absolute.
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
