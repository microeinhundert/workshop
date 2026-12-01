import { Array, Data, Effect, Equal, FileSystem, Function, Number, Option, Path, pipe, String } from 'effect';

import { MeasurementFailed } from './measurement-failures.ts';

/**
 * What a build the measurement compares is built from: a revision, which it builds in a detached worktree; a `dist`
 * folder built already, such as a copy patched by hand to try a change, which it runs as it is; or the package folder
 * of the working tree, which it builds in place.
 */
export type BuildSource = Data.TaggedEnum<{
  readonly DistFolder: {
    readonly folder: string;
  };
  readonly Revision: {
    readonly revision: string;
  };
  readonly WorkingTree: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Builds and matches a {@link BuildSource}.
 */
export const BuildSource = Data.taggedEnum<BuildSource>();

/**
 * What a measurement compares and how often: the build before the change, the build after it and the runs of each per
 * payload.
 */
export interface MeasurementRequest {
  readonly after: BuildSource;
  readonly before: BuildSource;
  readonly runs: number;
}

/**
 * How many runs of each build count per payload, unless {@link RUNS_OPTION} gives another number: a single run can be
 * off by 1–2 %, which the median of five leaves out.
 */
const DEFAULT_RUNS = 5;

/**
 * The option that gives the runs per build and payload, as `--runs 3` or `--runs=3`; a word without it, digits only
 * too (a short sha such as `1234567`), names a build.
 */
const RUNS_OPTION = '--runs';

/**
 * A whole number above 0 in decimal digits, which `Number.parse` alone does not tell from `0x3` or `1e1`.
 */
const WHOLE_NUMBER = /^[1-9]\d*$/u;

/**
 * The runs a value of {@link RUNS_OPTION} gives: a whole number above 0, in decimal digits.
 */
const runsOf = (value: string): Option.Option<number> => {
  if (!WHOLE_NUMBER.test(value)) {
    return Option.none();
  }

  return Number.parse(value);
};

/**
 * The words of a command line with `--runs=N` written as `--runs N`.
 */
const separated = (args: readonly string[]) => {
  return Array.flatMap(args, (arg) => {
    if (!pipe(arg, String.startsWith(`${RUNS_OPTION}=`))) {
      return [arg];
    }

    return [RUNS_OPTION, pipe(arg, String.slice(RUNS_OPTION.length + 1))];
  });
};

/**
 * What a command line says apart from {@link RUNS_OPTION}: the words that name builds, and the runs it gives
 * ({@link DEFAULT_RUNS} without the option); fails when the option gives no whole number above 0.
 */
const runsAndBuilds = Effect.fn('runsAndBuilds')(function* (args: readonly string[]) {
  const words = separated(args);
  const at = Array.findFirstIndex(words, Equal.equals(RUNS_OPTION));

  if (Option.isNone(at)) {
    return {
      builds: words,
      runs: DEFAULT_RUNS,
    };
  }

  const value = Array.get(words, at.value + 1);
  const runs = Option.flatMap(value, runsOf);

  if (Option.isNone(runs)) {
    return yield* MeasurementFailed.make({
      message: `${RUNS_OPTION} takes a whole number above 0, but the command line gives ${Option.getOrElse(value, Function.constant('none'))}.`,
    });
  }

  return {
    builds: [...Array.take(words, at.value), ...Array.drop(words, at.value + 2)],
    runs: runs.value,
  };
});

/**
 * What a build is called in the measurement's report: its revision, its `dist` folder or `working tree`.
 */
export const labelOf = BuildSource.$match({
  DistFolder: ({ folder }) => {
    return folder;
  },
  Revision: ({ revision }) => {
    return revision;
  },
  WorkingTree: Function.constant('working tree'),
});

/**
 * Whether the path names a folder that exists; nothing there is no folder, but a path that cannot be read, such as one
 * without permission, fails rather than passing for a revision.
 */
const isFolder = Effect.fn('isFolder')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.stat(folder).pipe(
    Effect.map((info) => {
      return info.type === 'Directory';
    }),
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(false);
    }),
    Effect.mapError((error) => {
      return MeasurementFailed.make({
        cause: error,
        message: `The measurement could not tell whether ${folder} is a dist folder or a revision: ${error.message}`,
      });
    }),
  );
});

/**
 * The folder as a built `dist` folder; fails unless it holds the bundled bin (`cli.mjs`).
 */
const distFolderOf = Effect.fn('distFolderOf')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const built = yield* fileSystem.exists(path.join(folder, 'cli.mjs'));

  if (!built) {
    return yield* MeasurementFailed.make({
      message: `${folder} holds no cli.mjs, so it is not a built dist folder: name the dist folder itself, built with \`npm run build\`.`,
    });
  }

  return BuildSource.DistFolder({
    folder,
  });
});

/**
 * The build one word of the command line names: a folder that exists is a built `dist` folder, and anything else a
 * revision.
 */
const sourceOf = Effect.fn('sourceOf')(function* (arg: string) {
  const path = yield* Path.Path;
  const folder = path.resolve(arg);

  if (yield* isFolder(folder)) {
    return yield* distFolderOf(folder);
  }

  return BuildSource.Revision({
    revision: arg,
  });
});

/**
 * The build before the change when the command line names none.
 */
const HEAD: BuildSource = BuildSource.Revision({
  revision: 'HEAD',
});

/**
 * The build after the change when the command line names none.
 */
const WORKING_TREE: BuildSource = BuildSource.WorkingTree();

/**
 * What the command line (`[before] [after] [--runs N]`) asks for: the build before the change (`HEAD` unless given) and
 * the one after it (the working tree unless given), each a revision or a built `dist` folder, and the runs per build
 * and payload ({@link DEFAULT_RUNS} unless given); a relative folder is resolved against the folder the script runs in.
 */
export const requestOf = Effect.fn('requestOf')(function* (args: readonly string[]) {
  const { builds, runs } = yield* runsAndBuilds(args);

  const sources = yield* Effect.forEach(builds, sourceOf, {
    concurrency: 1,
  });

  if (sources.length > 2) {
    return yield* MeasurementFailed.make({
      message: `The measurement compares two builds, but the command line names ${sources.length}: ${Array.join(Array.map(sources, labelOf), ', ')}.`,
    });
  }

  const request: MeasurementRequest = {
    after: Option.getOrElse(Array.get(sources, 1), Function.constant(WORKING_TREE)),
    before: Option.getOrElse(Array.get(sources, 0), Function.constant(HEAD)),
    runs,
  };

  return request;
});
