import { Array, Effect, FileSystem, Function, Number, Option, Order, Path, pipe, String } from 'effect';

/**
 * A build's folder in Playwright's browsers folder: the browser's name, then its revision (`chromium-1255`).
 */
const BUILD_FOLDER = /^(.+)-(\d+)$/u;

/**
 * The browser and revision a build's folder names.
 */
const buildOf = (folder: string) => {
  return pipe(
    folder,
    String.match(BUILD_FOLDER),
    Option.flatMap((match) => {
      return Option.map(Number.parse(match[2] ?? String.empty), (revision) => {
        return {
          browser: match[1] ?? String.empty,
          revision,
        };
      });
    }),
  );
};

/**
 * An installed build's executable, with the revision it was built at.
 */
interface Candidate {
  readonly executable: string;
  readonly revision: number;
}

/**
 * Newer builds first.
 */
const NEWEST_FIRST: Order.Order<Candidate> = Order.flip(
  Order.mapInput(Number.Order, (candidate: Candidate) => {
    return candidate.revision;
  }),
);

/**
 * The executables of the builds of a browser in a browsers folder, newest first; none where the folder is missing.
 */
const installedBuilds = Effect.fnUntraced(function* (browsers: string, browser: string, executable: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folders = yield* fileSystem.readDirectory(browsers).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  return pipe(
    folders,
    Array.flatMap((folder) => {
      return pipe(
        buildOf(folder),
        Option.filter((installed) => {
          return installed.browser === browser;
        }),
        Option.map((installed): Candidate => {
          return {
            executable: path.join(browsers, folder, executable),
            revision: installed.revision,
          };
        }),
        Option.toArray,
      );
    }),
    Array.sort(NEWEST_FIRST),
  );
});

/**
 * The Chromium executable to launch, given the one the pinned Playwright wants (`chromium.executablePath()`): that one
 * where it is installed, or else the executable of the newest build of the same browser installed beside it, as a
 * cloud image ships an older build and blocks the download of the wanted one. With no build of the browser installed,
 * the wanted one, unchanged.
 */
export const installedChromium = Effect.fn('installedChromium')(function* (wanted: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const build = path.dirname(path.dirname(wanted));

  if (yield* fileSystem.exists(wanted)) {
    return wanted;
  }

  const candidates = yield* Option.match(buildOf(path.basename(build)), {
    onNone: () => {
      return Effect.succeed(Array.empty<Candidate>());
    },
    onSome: (wantedBuild) => {
      return installedBuilds(path.dirname(build), wantedBuild.browser, path.relative(build, wanted));
    },
  });

  const installed = yield* Effect.findFirst(candidates, (candidate) => {
    return fileSystem.exists(candidate.executable);
  });

  return pipe(
    installed,
    Option.map((candidate) => {
      return candidate.executable;
    }),
    Option.getOrElse(Function.constant(wanted)),
  );
});
