import { gitRunWithin, REDIRECTING_GIT } from '@microeinhundert/git';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

import { TextFilesUnlisted } from '#src/shared/api/text-file-failures.ts';
import { trackedPaths } from '#src/shared/lib/tracked-paths.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * How long a listing may take: far above what `git ls-files` needs in a large repository, so only a git that hangs
 * meets it.
 */
const LISTING_DEADLINE = Duration.minutes(2);

/**
 * The character that marks a file as binary: text files never hold it.
 */
const NUL = '\u0000';

/**
 * The standard output of `git <args>` run in the root, on the root's repository alone: none of the variables that point
 * git elsewhere is inherited (`REDIRECTING_GIT`), which a git hook running the checks sets. It fails with
 * `TextFilesUnlisted` when git exits non-zero and with `GitFailed` when git does not run to an exit code.
 */
const gitListing = Effect.fn('gitListing')(function* (root: string, args: readonly string[]) {
  const listing = yield* gitRunWithin(root, args, {
    deadline: LISTING_DEADLINE,
    environment: REDIRECTING_GIT,
  });

  if (listing.exitCode !== 0) {
    return yield* TextFilesUnlisted.make({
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
 * The text of a file, unless it is binary, no longer in the working tree or no regular file: an untracked path, which
 * git lists without its mode, may be a symbolic link, whose target is no text of the repository's own, and a file
 * another process writes and removes (an editor's swap file, a task's temporary output) may be gone by any call.
 */
const textOf = Effect.fn('textOf')(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = path.join(root, file);

  const info = yield* fileSystem.lstat(absolute).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  if (Option.isNone(info) || info.value.type !== 'File') {
    return Option.none<TextFile>();
  }

  const text = yield* fileSystem.readFileString(absolute).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  if (Option.isNone(text) || pipe(text.value, String.includes(NUL))) {
    return Option.none<TextFile>();
  }

  return Option.some<TextFile>({
    path: file,
    text: text.value,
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
