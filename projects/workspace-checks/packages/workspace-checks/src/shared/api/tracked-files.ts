import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { TrackedFilesUnlisted } from '#src/shared/api/tracked-file-failures.ts';
import { trackedPaths } from '#src/shared/lib/tracked-paths.ts';
import type { TrackedFile } from '#src/shared/model/tracked-file.ts';

/**
 * The variables that point git at another repository, index or work tree, which a git hook running the checks sets:
 * each is removed, so git lists the files of the folder it runs in.
 */
const REDIRECTING_GIT = {
  GIT_COMMON_DIR: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_WORK_TREE: undefined,
} as const satisfies { readonly [Name in string]: undefined };

/**
 * The character that marks a file as binary: text files never hold it.
 */
const NUL = '\u0000';

/**
 * The standard output of `git <args>` run in the root, failing with `TrackedFilesUnlisted` when git exits non-zero.
 */
const gitListing = Effect.fn('gitListing')(function* (root: string, args: readonly string[]) {
  const listing = yield* runProcess(
    ChildProcess.make('git', args, {
      cwd: root,
      env: REDIRECTING_GIT,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  if (listing.exitCode !== 0) {
    return yield* TrackedFilesUnlisted.make({
      exitCode: listing.exitCode,
      message: `git ${Array.join(args, ' ')} exited with ${listing.exitCode} in ${root}`,
      stderr: listing.stderr,
    });
  }

  return listing.stdout;
});

/**
 * The paths, relative to the root, of every regular file git tracks in the repository, working-tree additions that are
 * staged included.
 */
export const trackedFilePaths = Effect.fn('trackedFilePaths')(function* (root: string) {
  const stdout = yield* gitListing(root, ['ls-files', '--stage', '-z']);

  return trackedPaths(stdout);
});

/**
 * The paths, relative to the root, of every file on disk that git neither tracks nor ignores: the files a change adds
 * before `git add`.
 */
export const untrackedFilePaths = Effect.fn('untrackedFilePaths')(function* (root: string) {
  const stdout = yield* gitListing(root, ['ls-files', '--others', '--exclude-standard', '-z']);

  return Array.filter(String.split(stdout, NUL), String.isNonEmpty);
});

/**
 * Whether a path is a regular file in the working tree: an untracked path, which git lists without its mode, may be a
 * symbolic link, whose target is no text of the repository's own.
 */
const isRegularFile = Effect.fn('isRegularFile')(function* (absolute: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(absolute);

  if (!exists) {
    return false;
  }

  const info = yield* fileSystem.lstat(absolute);

  return info.type === 'File';
});

/**
 * The text of a file, unless it is binary, no longer in the working tree or no regular file.
 */
const textOf = Effect.fn('textOf')(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = path.join(root, file);

  if (!(yield* isRegularFile(absolute))) {
    return Option.none<TrackedFile>();
  }

  const text = yield* fileSystem.readFileString(absolute);

  if (pipe(text, String.includes(NUL))) {
    return Option.none<TrackedFile>();
  }

  return Option.some<TrackedFile>({
    path: file,
    text,
  });
});

/**
 * The text files among paths below the root, with their text, in the order of the paths.
 */
export const textFiles = Effect.fn('textFiles')(function* (root: string, paths: readonly string[]) {
  const files = yield* Effect.forEach(
    paths,
    (file) => {
      return textOf(root, file);
    },
    {
      concurrency: 32,
    },
  );

  return Array.getSomes(files);
});
