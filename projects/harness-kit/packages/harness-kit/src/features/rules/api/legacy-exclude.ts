import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { gitRead } from '@microeinhundert/git';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, Predicate, String } from 'effect';

import { logGitReadFailed } from '#src/shared/api/git-failure-log.ts';
import { DryRun, reportedDrift } from '#src/shared/lib/dry-run.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * How long the git lookup may take; git answers from the repository's files, far sooner.
 */
const GIT_DEADLINE = Duration.seconds(5);

/**
 * Where the line harness-kit 1.x added for a target would be.
 */
interface LegacyPlace {
  /**
   * The repository's exclude file, absolute.
   */
  readonly file: string;
  /**
   * The line itself: `/<the folder's path in the working copy><target>/`.
   */
  readonly line: string;
  /**
   * The exclude file as git names it from the folder.
   */
  readonly shown: string;
}

/**
 * The {@link LegacyPlace} of a target synced in the folder; none outside a working copy or where git cannot tell.
 */
const legacyPlace = Effect.fnUntraced(function* (folder: string, target: string) {
  const path = yield* Path.Path;
  const answer = yield* gitRead(folder, ['rev-parse', '--show-prefix', '--git-path', 'info/exclude'], GIT_DEADLINE).pipe(Effect.tapError(logGitReadFailed), Effect.orElseSucceed(Option.none<string>));

  return Option.flatMap(answer, (text) => {
    const [prefix, excludeFile] = pipe(String.split(text, '\n'), Array.map(String.trim));

    return Option.map(Option.fromNullishOr(excludeFile), (shown): LegacyPlace => {
      return {
        file: path.resolve(folder, shown),
        line: `/${prefix ?? ''}${target}/`,
        shown,
      };
    });
  });
});

/**
 * Whether a line of the exclude file is the given one, a carriage return at its end ignored.
 */
const isLine = (line: string) => {
  return (candidate: string) => {
    return String.trimEnd(candidate) === line;
  };
};

/**
 * The lines of the exclude file; none when it does not exist.
 */
const excludeLines = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(file);

  if (!exists) {
    return Array.empty<string>();
  }

  return yield* Effect.map(fileSystem.readFileString(file), String.split('\n'));
});

/**
 * Writes the exclude file without the line of the place and names it; under a dry run (`DryRun`) writes nothing and
 * reports the line as drift.
 */
const withoutLine = Effect.fnUntraced(function* (place: LegacyPlace, lines: readonly string[], target: string) {
  const line = shownName(place.line);
  const shown = shownName(place.shown);

  if (yield* DryRun) {
    return yield* reportedDrift([`${shown} still holds ${line}, where harness-kit 1.x put it, so git does not see the rules of ${target}.`]);
  }

  yield* writeFileAtomic(place.file, Array.join(Array.filter(lines, Predicate.not(isLine(place.line))), '\n'));

  return [`Removed ${line} from ${shown}, where harness-kit 1.x put it, so git sees the rules of ${target} again.`];
});

/**
 * Removes the line harness-kit 1.x added to the repository's `info/exclude` for the rules target of the folder, which
 * 2.0 writes for the repository to commit: a line git would otherwise keep hiding the rules behind. It names the line
 * it removed; under a dry run (`DryRun`) it removes nothing and reports the line as drift (`reportedDrift`). Every
 * other line stays. A file that cannot be read or written is left as it is and logged as a warning, and a folder git
 * cannot place is passed over (the git read logs its own failure): none when nothing was removed.
 */
export const legacyExcludeLines = Effect.fnUntraced(
  function* (folder: string, target: string) {
    const place = yield* legacyPlace(folder, target);

    if (Option.isNone(place)) {
      return Array.empty<string>();
    }

    const lines = yield* excludeLines(place.value.file);

    if (!Array.some(lines, isLine(place.value.line))) {
      return Array.empty<string>();
    }

    return yield* withoutLine(place.value, lines, target);
  },
  (effect) => {
    return effect.pipe(
      Effect.catch((error) => {
        return Effect.logWarning('legacy_exclude_unusable').pipe(
          Effect.annotateLogs({
            problem: causeProblem(error),
          }),
          Effect.as(Array.empty<string>()),
        );
      }),
    );
  },
);
