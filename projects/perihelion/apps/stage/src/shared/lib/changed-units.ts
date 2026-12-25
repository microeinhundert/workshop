import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Function, HashMap, HashSet, Option, Path, pipe, type PlatformError, Predicate, String, Tuple } from 'effect';

import type { AnalysisUnit } from '#src/shared/lib/analysis-database.ts';
import { filesChangedSince, sharedCommit } from '#src/shared/lib/source-git.ts';
import { includedFiles } from '#src/shared/model/dependency-file.ts';
import { IncludesUnreadable } from '#src/shared/model/lint-failures.ts';
import { decidesEveryUnit, everyUnit, type IncludesNote, type NotedUnit, selectionInWords, unitsToCheck } from '#src/shared/model/lint-selection.ts';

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
 * What the disk answers about a file, none where the file is not there; a failure naming the file where the disk
 * refuses.
 */
const whereThere = (file: string) => {
  return <Value, Requirements>(asked: Effect.Effect<Value, PlatformError.PlatformError, Requirements>) => {
    return Effect.mapError(absentWhenMissing(asked), (cause) => {
      return IncludesUnreadable.make({
        message: `${file}, which tells what a translation unit includes, cannot be read: ${cause.message}`,
      });
    });
  };
};

/**
 * When a file was last written, in milliseconds, none where it is not there.
 */
const lastWritten = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.stat(file).pipe(whereThere(file));

  return pipe(
    info,
    Option.flatMap(({ mtime }) => {
      return mtime;
    }),
    Option.map((time) => {
      return time.getTime();
    }),
  );
});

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
 * What a dependency file of the build notes of a unit's includes; none where it is not there, as before the first
 * build.
 */
const noteIn = (root: string) => {
  return Effect.fnUntraced(function* (dependencyFile: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const written = yield* lastWritten(dependencyFile);
    const text = yield* fileSystem.readFileString(dependencyFile).pipe(whereThere(dependencyFile));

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
      return Effect.map(
        lastWritten(file),
        Option.map((time) => {
          return Tuple.make(file, time);
        }),
      );
    },
    {
      concurrency: FILES_AT_ONCE,
    },
  );

  return HashMap.fromIterable(Array.getSomes(times));
});

/**
 * The translation units a change reaches: those that changed, those that include a file that did, read from the
 * dependency file the build wrote as it compiled each, and those whose dependency file does not tell what they include
 * now; or every unit where a file that decides how each is analysed is among what changed.
 */
const reachedUnits = Effect.fnUntraced(function* (root: string, units: readonly AnalysisUnit[], changed: readonly string[]) {
  const path = yield* Path.Path;
  const deciding = Array.filter(changed, decidesEveryUnit);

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
    writtenAt: times,
  });
});

/**
 * The commit a lint looks back to, none where it looks back to none. Fails with `SourceGitUnanswered` where git knows
 * no such commit, or none it shares with `HEAD`.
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
 * The source files of the translation units to check: all of them where the lint looks back to no commit, else those
 * the change since then reaches, telling how many of how many they are and why those, or that there is none. What has
 * changed is asked here, right before the dependency files are read: a file changed and built between the two would
 * count neither as changed nor as newer than what names it. Fails with `SourceGitUnanswered` where git cannot tell.
 */
export const filesToCheck = Effect.fn('filesToCheck')(function* (root: string, units: readonly AnalysisUnit[], lookedBack: Option.Option<LookBack>) {
  if (Option.isNone(lookedBack)) {
    return Array.map(units, ({ file }) => {
      return file;
    });
  }

  const { base, commit } = lookedBack.value;
  const changed = yield* filesChangedSince(root, commit);
  const selection = yield* reachedUnits(root, units, changed);

  yield* Console.log(selectionInWords(selection, base));

  return selection.files;
});
