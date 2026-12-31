import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Function, HashMap, HashSet, Option, Path, type PlatformError, Predicate, String, Tuple } from 'effect';

import { hasCompiledSource } from '#src/features/source-lint/api/build-files.ts';
import { lastWritten } from '#src/features/source-lint/api/file-times.ts';
import type { AnalysisUnit } from '#src/features/source-lint/lib/analysis-database.ts';
import { sharedBuildFiles } from '#src/features/source-lint/lib/shared-modules.ts';
import { includedFiles } from '#src/features/source-lint/model/dependency-file.ts';
import { IncludesUnreadable } from '#src/features/source-lint/model/lint-failures.ts';
import { type AskedUnits, requireWithinLimit } from '#src/features/source-lint/model/lint-request.ts';
import { allInWords, decidesEveryUnit, everyUnit, type IncludesNote, isBuildFile, noneReachedInWords, type NotedUnit, reachedInWords, unitsToCheck } from '#src/features/source-lint/model/lint-selection.ts';
import { filesChangedSince, sharedCommit } from '#src/features/sources/lib/source-git.ts';

/**
 * How many files are read or looked at at once.
 */
const FILES_AT_ONCE = 16;

/**
 * The folder of the project the build writes into. Its files (the reflection tool's headers, the definitions) follow
 * from the project's own, so a change to them is one to those.
 */
const BUILD_FOLDER = 'Intermediate';

/**
 * The base a lint was asked to look back to, as the person named it, and the commit it shares with `HEAD`.
 */
interface LookBack {
  readonly base: string;
  readonly commit: string;
}

/**
 * A lint of what has changed since a commit, with the most translation units it may check, none for any number.
 */
interface ReachAsked extends LookBack {
  readonly atMost: Option.Option<number>;
}

/**
 * Which translation units a lint is asked to check: those a change since a commit reaches, or all of them where it
 * looks back to none, and the most it may check, none for any number.
 */
interface UnitsAsked {
  readonly atMost: Option.Option<number>;
  readonly lookedBack: Option.Option<LookBack>;
}

/**
 * Names the file, one that tells what a translation unit includes, where the disk refuses an answer about it.
 */
const orUnreadable = (file: string) => {
  return Effect.mapError((cause: PlatformError.PlatformError) => {
    return IncludesUnreadable.make({
      message: `${file}, which tells what a translation unit includes, cannot be read: ${cause.message}`,
    });
  });
};

/**
 * The project's own files that a dependency file names.
 */
const projectFiles = Effect.fnUntraced(function* (root: string, text: string) {
  const path = yield* Path.Path;
  const isBuilt = String.startsWith(`${path.join(root, BUILD_FOLDER)}/`);

  return Array.flatMap(includedFiles(text, root), (file) => {
    return Option.toArray(Option.liftPredicate(path.normalize(file), Predicate.not(isBuilt)));
  });
});

/**
 * What a dependency file of the build notes of a unit's includes;
 * none where it is not there, as before the first build.
 */
const noteIn = (root: string) => {
  return Effect.fnUntraced(function* (dependencyFile: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const written = yield* lastWritten(dependencyFile).pipe(orUnreadable(dependencyFile));
    const text = yield* absentWhenMissing(fileSystem.readFileString(dependencyFile)).pipe(orUnreadable(dependencyFile));

    const files = yield* Effect.transposeOption(
      Option.map(text, (names) => {
        return projectFiles(root, names);
      }),
    );

    return Option.zipWith(written, files, (writtenAt, own): IncludesNote => {
      return {
        files: own,
        writtenAt,
      };
    });
  });
};

/**
 * A translation unit with what the build noted of its includes.
 */
const notedUnit = (root: string) => {
  return Effect.fnUntraced(function* ({ dependencyFile, file }: AnalysisUnit) {
    const note = yield* Option.match(dependencyFile, {
      onNone: Function.constant(Effect.succeedNone),
      onSome: noteIn(root),
    });

    const unit: NotedUnit = {
      file,
      note,
    };

    return unit;
  });
};

/**
 * When each file the units' notes name was last written, those that are not there left out.
 */
const writtenTimes = Effect.fnUntraced(function* (units: readonly NotedUnit[]) {
  const named = HashSet.fromIterable(
    Array.flatMap(units, ({ note }) => {
      return Array.flatMap(Option.toArray(note), ({ files }) => {
        return files;
      });
    }),
  );

  const times = yield* Effect.forEach(
    named,
    (file) => {
      return lastWritten(file).pipe(
        orUnreadable(file),
        Effect.map(
          Option.map((time) => {
            return Tuple.make(file, time);
          }),
        ),
      );
    },
    {
      concurrency: FILES_AT_ONCE,
    },
  );

  return HashMap.fromIterable(Array.getSomes(times));
});

/**
 * The translation units a change reaches: those that changed, those of a module whose build file did, those
 * that include a file that did, read from the dependency file the build wrote as it compiled each, and
 * those whose dependency file does not tell what they include now; or every unit where a file that decides
 * how each is analysed is among what changed, as the build file of a module that another is built on.
 */
const reachedUnits = Effect.fnUntraced(function* (root: string, units: readonly AnalysisUnit[], changed: readonly string[]) {
  const path = yield* Path.Path;
  const buildFiles = Array.filter(changed, isBuildFile);
  const shared = yield* sharedBuildFiles(root, buildFiles).pipe(orUnreadable('a Build.cs of Source/'));
  const deciding = Array.appendAll(Array.filter(changed, decidesEveryUnit), shared);

  if (Array.isReadonlyArrayNonEmpty(deciding)) {
    return everyUnit(units, deciding);
  }

  const noted = yield* Effect.forEach(units, notedUnit(root), {
    concurrency: FILES_AT_ONCE,
  });

  const times = yield* writtenTimes(noted);

  return unitsToCheck(noted, {
    changed: HashSet.fromIterable(
      Array.map(changed, (file) => {
        return path.join(root, file);
      }),
    ),
    changedModules: Array.map(buildFiles, (file) => {
      return path.join(root, path.dirname(file));
    }),
    writtenAt: times,
  });
});

/**
 * Whether the checkout holds a built stage as a lint of a change needs one: a build has written, for one source at
 * least, what the source includes. Fails with `IncludesUnreadable` where the build's folder cannot be read.
 */
export const holdsBuiltStage = Effect.fn('holdsBuiltStage')((buildFiles: string) => {
  return hasCompiledSource(buildFiles).pipe(orUnreadable(buildFiles));
});

/**
 * The commit a lint looks back to, none where it looks back to none. Fails with
 * `SourceGitUnanswered` where git knows no such commit, or none it shares with `HEAD`.
 */
export const lookBack = Effect.fn('lookBack')(function* (root: string, since: Option.Option<string>) {
  return yield* Effect.transposeOption(
    Option.map(since, (base) => {
      return Effect.map(sharedCommit(root, base), (commit): LookBack => {
        return {
          base,
          commit,
        };
      });
    }),
  );
});

/**
 * The source files of the translation units the change since a commit reaches, held to the most
 * units the lint may check: tells how many of how many they are and why those, or that there is
 * none. What has changed is asked here, right before the dependency files are read: a file changed
 * and built between the two would count neither as changed nor as newer than what names it.
 */
const reachedFiles = Effect.fnUntraced(function* (root: string, units: readonly AnalysisUnit[], { atMost, base, commit }: ReachAsked) {
  const changed = yield* filesChangedSince(root, commit);
  const { files, reasons, total } = yield* reachedUnits(root, units, changed);

  if (!Array.isReadonlyArrayNonEmpty(reasons)) {
    yield* Console.log(noneReachedInWords(total, base));

    return files;
  }

  const inWords = reachedInWords(
    {
      files,
      reasons,
      total,
    },
    base,
  );

  const asked: AskedUnits = {
    count: files.length,
    inWords,
    root,
    since: Option.some(base),
  };

  yield* Effect.fromResult(requireWithinLimit(asked, atMost));
  yield* Console.log(`checking ${inWords}`);

  return files;
});

/**
 * The source files of the translation units to check: all of them where the lint looks back to no commit, else those
 * the change since then reaches ({@link reachedFiles}). Fails with `LintLimitExceeded` where they are more than the
 * lint may check, and with `SourceGitUnanswered` where git cannot tell what has changed.
 */
export const filesToCheck = Effect.fn('filesToCheck')(function* (root: string, units: readonly AnalysisUnit[], { atMost, lookedBack }: UnitsAsked) {
  if (Option.isSome(lookedBack)) {
    return yield* reachedFiles(root, units, {
      ...lookedBack.value,
      atMost,
    });
  }

  const asked: AskedUnits = {
    count: units.length,
    inWords: allInWords(units.length),
    root,
    since: Option.none(),
  };

  yield* Effect.fromResult(requireWithinLimit(asked, atMost));

  return Array.map(units, ({ file }) => {
    return file;
  });
});
