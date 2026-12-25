import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, HashMap, Option, Path, type PlatformError, String, Tuple } from 'effect';

import { lastWritten } from '#src/shared/api/file-times.ts';

/**
 * How the name of a response file ends, which holds the arguments of one of the build's actions. A build runs an
 * action again whose response file is newer than what it made.
 */
const RESPONSE_FILE_END = '.rsp';

/**
 * How the name of the file the build tool notes a build's actions in ends, which a build writes and the run that writes
 * the compile database does not.
 */
const MAKEFILE_END = 'Makefile.bin';

/**
 * What the build tool adds to the name of a response file it replaces: the version before stays there.
 */
const REPLACED_END = '.old';

/**
 * How many files are looked at or moved at once.
 */
const FILES_AT_ONCE = 16;

/**
 * When each file was last written, in milliseconds.
 */
type FileTimes = HashMap.HashMap<string, number>;

/**
 * When the response files and the makefiles of a build were last written.
 */
interface BuildTimes {
  readonly makefiles: FileTimes;
  readonly responseFiles: FileTimes;
}

/**
 * The files below the build's folder, none before the first build.
 */
const filesBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const listed = yield* absentWhenMissing(
    fileSystem.readDirectory(folder, {
      recursive: true,
    }),
  );

  return Array.map(Option.getOrElse(listed, Array.empty<string>), (name) => {
    return path.join(folder, name);
  });
});

/**
 * When files were last written, those that are gone meanwhile left out.
 */
const timesOf = Effect.fnUntraced(function* (files: readonly string[]) {
  const times = yield* Effect.forEach(
    files,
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

  const written: FileTimes = HashMap.fromIterable(Array.getSomes(times));

  return written;
});

/**
 * When the response files and the makefiles below the build's folder were last written.
 */
const buildTimes = Effect.fnUntraced(function* (folder: string) {
  const files = yield* filesBelow(folder);

  const times: BuildTimes = {
    makefiles: yield* timesOf(Array.filter(files, String.endsWith(MAKEFILE_END))),
    responseFiles: yield* timesOf(Array.filter(files, String.endsWith(RESPONSE_FILE_END))),
  };

  return times;
});

/**
 * The files that were there before and have been written since.
 */
const rewritten = (before: FileTimes, after: FileTimes) => {
  const moved = HashMap.filter(before, (time, file) => {
    return Option.exists(HashMap.get(after, file), (now) => {
      return now !== time;
    });
  });

  return Array.fromIterable(HashMap.keys(moved));
};

/**
 * Moves the version before of every response file written since back into its place, which keeps its text and its time.
 * Every one is tried, and the first the disk refuses to move is the failure. Where a build ran meanwhile, which writes
 * its makefile, all stay: they may be that build's own.
 */
const putBack = Effect.fnUntraced(function* (folder: string, before: BuildTimes) {
  const fileSystem = yield* FileSystem.FileSystem;
  const after = yield* buildTimes(folder);

  if (Array.isReadonlyArrayNonEmpty(rewritten(before.makefiles, after.makefiles))) {
    return;
  }

  const [, refused] = yield* Effect.partition(
    rewritten(before.responseFiles, after.responseFiles),
    (file) => {
      return fileSystem.rename(String.concat(file, REPLACED_END), file);
    },
    {
      concurrency: FILES_AT_ONCE,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(refused)) {
    return yield* Array.headNonEmpty(refused);
  }
});

/**
 * What a look at the build's files or a move of them answers, none where the disk refuses: that is logged, and the work
 * goes on without it, since it costs the next build its time and nothing else.
 */
const orUnkept = (folder: string) => {
  return <Value, Requirements>(asked: Effect.Effect<Value, PlatformError.PlatformError, Requirements>) => {
    return Effect.matchEffect(asked, {
      onFailure: ({ message }) => {
        return Effect.logWarning('response_files_not_kept').pipe(
          Effect.annotateLogs({
            consequence: 'the next build compiles files again that have not changed',
            folder,
            reason: message,
          }),
          Effect.as(Option.none<Value>()),
        );
      },
      onSuccess: Effect.succeedSome,
    });
  };
};

/**
 * Does work that has the build tool write the response files in the build's folder anew, and puts those of the build
 * back once it has ended, however it ends. An installed engine's build tool writes the commands of a compile database,
 * without a precompiled header, into the very files of the build (`UEBuildTarget`, `IntermediateEnvironment`), and the
 * next build would then compile every file again.
 */
export const keepingResponseFiles = (folder: string) => {
  return <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.acquireUseRelease(
      buildTimes(folder).pipe(orUnkept(folder)),
      Function.constant(work),
      Option.match({
        onNone: Function.constant(Effect.void),
        onSome: (before) => {
          return putBack(folder, before).pipe(orUnkept(folder), Effect.asVoid);
        },
      }),
    );
  };
};
