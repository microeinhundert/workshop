import { gitRead, isIgnored } from '@microeinhundert/git';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Duration, Effect, FileSystem, Function, Match, Option, Path, pipe, String } from 'effect';

import type { IgnoreMode } from '#src/features/rules/model/rules-options.ts';
import { logGitReadFailed } from '#src/shared/api/git-failure-log.ts';

/**
 * How long one git lookup may take; git answers from the repository's files, far sooner.
 */
const GIT_DEADLINE = Duration.seconds(5);

/**
 * Whether git ignores a path below the folder; none when it cannot tell, which leaves the exclude file alone and warns
 * of nothing.
 */
const ignored = (folder: string, file: string) => {
  return isIgnored(folder, file, GIT_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.option);
};

/**
 * Where a folder lies in its git working copy: its path from the working copy's root (`apps/web/`, empty at the root)
 * and the repository's exclude file; none outside a working copy or where git cannot tell.
 */
const workingCopyPlace = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const answer = yield* gitRead(folder, ['rev-parse', '--show-prefix', '--git-path', 'info/exclude'], GIT_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.orElseSucceed(Option.none<string>));
  const lines = Option.map(answer, String.split('\n'));

  return Option.flatMap(lines, (found) => {
    return Option.map(Array.get(found, 1), (excludeFile) => {
      return {
        excludeFile: path.resolve(folder, String.trim(excludeFile)),
        prefix: pipe(Array.head(found), Option.map(String.trim), Option.getOrElse(Function.constant(''))),
      };
    });
  });
});

/**
 * Adds a pattern to the exclude file on a line of its own, after a newline when its last line has none, so its last
 * pattern stays whole; a file that cannot be read or written is left as it is, never overwritten with less, and the
 * failure is logged as a warning and a defect dropped (the exclusion is best effort, so it never fails the rule).
 */
const appendPattern = Effect.fnUntraced(
  function* (excludeFile: string, pattern: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    yield* fileSystem.makeDirectory(path.dirname(excludeFile), {
      recursive: true,
    });

    const exists = yield* fileSystem.exists(excludeFile);
    const existing = exists ? yield* fileSystem.readFileString(excludeFile) : '';
    const separator = String.isEmpty(existing) || pipe(existing, String.endsWith('\n')) ? '' : '\n';

    yield* fileSystem.writeFileString(excludeFile, `${existing}${separator}${pattern}\n`);
  },
  (effect) => {
    return effect.pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('exclude_file_append_failed').pipe(
          Effect.annotateLogs({
            problem: causeProblem(error),
          }),
        );
      }),
      Effect.ignore,
      Effect.catchDefect((defect) => {
        return Effect.logWarning('exclude_file_append_died').pipe(
          Effect.annotateLogs({
            problem: causeProblem(defect),
          }),
        );
      }),
    );
  },
);

/**
 * Where the target is not ignored: the pattern that would ignore it, the probe git is asked about, and the exclude
 * file.
 */
interface UnignoredTarget {
  readonly excludeFile: string;
  readonly pattern: string;
  readonly probe: string;
}

/**
 * The target as git does not ignore it in the folder's working copy; none outside a working copy or when git ignores
 * it.
 */
const unignoredTarget = Effect.fnUntraced(function* (folder: string, target: string) {
  const place = yield* workingCopyPlace(folder);
  const probe = `${target}/probe.md`;

  const alreadyIgnored = Option.isSome(place) ? yield* ignored(folder, probe) : Option.none<boolean>();

  if (Option.isNone(place) || !Option.contains(alreadyIgnored, false)) {
    return Option.none<UnignoredTarget>();
  }

  return Option.some<UnignoredTarget>({
    excludeFile: place.value.excludeFile,
    pattern: `/${place.value.prefix}${target}/`,
    probe,
  });
});

/**
 * Whether git ignores the target once its pattern is added to the repository's exclude file.
 */
const ignoredOnceExcluded = Effect.fnUntraced(function* (folder: string, unignored: UnignoredTarget) {
  yield* appendPattern(unignored.excludeFile, unignored.pattern);

  const nowIgnored = yield* ignored(folder, unignored.probe);

  // Where git cannot tell, the target counts as fixed: a warning to add the line by hand would be a guess.
  return !Option.contains(nowIgnored, false);
});

/**
 * The warning when git does not ignore the target, after adding it to the exclude file with `info-exclude`.
 */
const activeWarning = Effect.fnUntraced(function* (folder: string, target: string, mode: Exclude<IgnoreMode, 'none'>) {
  const unignored = yield* unignoredTarget(folder, target);

  if (Option.isNone(unignored)) {
    return Option.none<string>();
  }

  const fixed = yield* Match.value(mode).pipe(
    Match.when('warn', () => {
      return Effect.succeed(false);
    }),
    Match.when('info-exclude', () => {
      return ignoredOnceExcluded(folder, unignored.value);
    }),
    Match.exhaustive,
  );

  if (fixed) {
    return Option.none<string>();
  }

  return Option.some(`git does not ignore ${target} in ${folder}, so the rules written there show up as untracked files: add \`${unignored.value.pattern}\` to the repository's .gitignore.`);
});

/**
 * Keeps the rules target out of git: when the session's folder lies in a working copy whose git does not ignore the
 * target, `info-exclude` adds the target to the repository's exclude file, and a warning naming the line to add to
 * `.gitignore` is returned when git still does not ignore it (or at once with `warn`). Outside a working copy, with
 * `none`, or when git ignores the target, nothing.
 */
export const targetIgnoreWarning = (folder: string, target: string, mode: IgnoreMode) => {
  return Match.value(mode).pipe(
    Match.when('none', Function.constant(Effect.succeedNone)),
    Match.whenOr('info-exclude', 'warn', (active) => {
      return activeWarning(folder, target, active);
    }),
    Match.exhaustive,
  );
};
