import { Array, Data, Effect, FileSystem, Function, Number, Option, Path, pipe } from 'effect';

import { MeasurementFailed } from './measurement-failed.ts';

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
    readonly packageRoot: string;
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
 * How many runs of each build count per payload, unless the command line gives another number: a single run can be off
 * by 1–2 %, which the median of five leaves out.
 */
const DEFAULT_RUNS = 5;

/**
 * The runs a command-line argument gives: a whole number above 0.
 */
const runsOf = (arg: string): Option.Option<number> => {
  return Option.filter(Number.parse(arg), (runs) => {
    return globalThis.Number.isInteger(runs) && runs > 0;
  });
};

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
 * The build one argument of the command line names: a folder that exists is a built `dist` folder; otherwise a whole
 * number names none, since it is the runs, and anything else is a revision.
 */
const sourceOf = Effect.fn('sourceOf')(function* (arg: string) {
  const path = yield* Path.Path;
  const folder = path.resolve(arg);

  if (yield* isFolder(folder)) {
    return yield* Effect.asSome(distFolderOf(folder));
  }

  return Option.match(runsOf(arg), {
    onNone: () => {
      return Option.some(
        BuildSource.Revision({
          revision: arg,
        }),
      );
    },
    onSome: Function.constant(Option.none<BuildSource>()),
  });
});

/**
 * The build before the change when the command line names none.
 */
const HEAD: BuildSource = BuildSource.Revision({
  revision: 'HEAD',
});

/**
 * What the command line (`[before] [after] [runs]`) asks for: the build before the change (`HEAD` unless given) and the
 * one after it (the working tree unless given), each a revision or a built `dist` folder, and the runs per build and
 * payload ({@link DEFAULT_RUNS} unless given); a relative folder is resolved against the folder the script runs in.
 */
export const requestOf = Effect.fn('requestOf')(function* (args: readonly string[]) {
  const path = yield* Path.Path;

  const named = yield* Effect.forEach(args, sourceOf, {
    concurrency: 1,
  });

  const sources = Array.getSomes(named);

  if (sources.length > 2) {
    return yield* MeasurementFailed.make({
      message: `The measurement compares two builds, but the command line names ${sources.length}: ${Array.join(Array.map(sources, labelOf), ', ')}.`,
    });
  }

  const request: MeasurementRequest = {
    after: Option.getOrElse(Array.get(sources, 1), () => {
      return BuildSource.WorkingTree({
        packageRoot: path.join(import.meta.dirname, '..', '..'),
      });
    }),
    before: Option.getOrElse(Array.get(sources, 0), Function.constant(HEAD)),
    runs: pipe(Array.map(args, runsOf), Array.getSomes, Array.last, Option.getOrElse(Function.constant(DEFAULT_RUNS))),
  };

  return request;
});
