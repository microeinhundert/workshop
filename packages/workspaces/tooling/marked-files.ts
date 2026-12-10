import { spawnSync } from 'node:child_process';
import { env } from 'node:process';

/**
 * What a search for marked files takes: the folder it searches, the marker's name (`node-only` for a line that starts
 * `// @node-only`), and the pathspecs below the folder it keeps to (all of it when absent).
 */
export interface MarkedFilesOptions {
  readonly folder: string;
  readonly marker: string;
  readonly pathspecs?: readonly string[];
}

/**
 * A marker's name: lower-case words joined by hyphens, so that the search reads none of it as a pattern.
 */
const MARKER_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

/**
 * What git writes when the folder is in no working copy.
 */
const NO_REPOSITORY = 'not a git repository';

/**
 * The exit code of a `git grep` that found a line.
 */
const MATCH = 0;

/**
 * The exit code of a `git grep` that found no line.
 */
const NO_MATCH = 1;

/**
 * The paths in the output of a `git grep -z`, each ended by a NUL, in alphabetical order.
 */
const listedPaths = (output: string): readonly string[] => {
  return output
    .split('\0')
    .filter((file) => {
      return file !== '';
    })
    .toSorted();
};

/**
 * The files below a folder that carry a marker: a line that starts `// @<marker>`, followed by nothing or by anything
 * but a further letter, digit, underscore or hyphen of a name (`// @node-only: <reason>`). A module says what it is in
 * its own text, and a reader maps the marker back to the paths, so no list of paths is kept beside the files. The paths
 * are relative to the folder, as git names them, in alphabetical order.
 *
 * One `git grep` finds them: the files git tracks and the new ones it does not ignore, so a build's output is left out.
 * A folder in no git repository holds no such file, whatever the person's git is configured to search there. Any other
 * failure of the search throws, naming the folder.
 *
 * This module imports nothing but Node and runs synchronously, unlike the rest of the package: a harness configuration
 * calls it at its top level, and a hook imports that configuration again in a new process for every call, where an
 * import of Effect from source would cost more than the hook may take.
 */
export const markedFiles = ({ folder, marker, pathspecs = [] }: MarkedFilesOptions): readonly string[] => {
  if (!MARKER_NAME.test(marker)) {
    throw new Error(`The marker \`${marker}\` is not a name: write lower-case words joined by hyphens, such as \`node-only\`.`);
  }

  const { error, status, stderr, stdout } = spawnSync('git', ['-c', 'grep.fallbackToNoIndex=false', 'grep', '--untracked', '--files-with-matches', '-z', '-I', '--extended-regexp', '-e', `^// @${marker}([^A-Za-z0-9_-]|$)`, '--', ...pathspecs], {
    cwd: folder,
    encoding: 'utf8',
    // git words its failures in English whatever the person's language, so the one read below holds everywhere.
    env: {
      ...env,
      LC_ALL: 'C',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // A git that did not start (no such folder, no git) leaves no exit code and no output.
  if (error !== undefined) {
    throw new Error(`${folder} could not be searched for the marker \`${marker}\`: git did not start.`, {
      cause: error,
    });
  }

  if (status === MATCH) {
    return listedPaths(stdout);
  }

  if (status === NO_MATCH || stderr.includes(NO_REPOSITORY)) {
    return [];
  }

  throw new Error(`${folder} could not be searched for the marker \`${marker}\`: ${stderr.trim()}`);
};
