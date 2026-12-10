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
 * The folder name of the headless shell Playwright launches by default for a build of Chromium (`chromium-1255` →
 * `chromium_headless_shell-1255`).
 */
const shellFolder = (revision: number) => {
  return `chromium_headless_shell-${revision}`;
};

/**
 * The newest installed build of the same browser beside the wanted one, none where none is installed.
 */
const newestInstalled = Effect.fnUntraced(function* (wanted: string, build: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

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

  return Option.map(installed, (candidate) => {
    return candidate.executable;
  });
});

/**
 * The Chromium executable to launch, given the one the pinned Playwright wants (`chromium.executablePath()`, its full
 * build): that one where it is installed; none where Playwright's own launch works, since the headless shell of the
 * wanted build is installed (`playwright install --only-shell`, as CI does) or no build of the browser is (Playwright
 * then names what is missing); or else the executable of the newest build of the same browser installed beside it, as a
 * cloud image ships an older build and blocks the download of the wanted one.
 */
export const installedChromium = Effect.fn('installedChromium')(function* (wanted: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const build = path.dirname(path.dirname(wanted));

  if (yield* fileSystem.exists(wanted)) {
    return Option.some(wanted);
  }

  const shell = Option.map(buildOf(path.basename(build)), (wantedBuild) => {
    return path.join(path.dirname(build), shellFolder(wantedBuild.revision));
  });

  const shellInstalled = yield* Option.match(shell, {
    onNone: Function.constant(Effect.succeed(false)),
    onSome: fileSystem.exists,
  });

  if (shellInstalled) {
    return Option.none<string>();
  }

  return yield* newestInstalled(wanted, build);
});

/**
 * The part of Playwright's launch options that names the executable to start.
 */
interface ExecutableOptions {
  readonly executablePath?: string;
}

/**
 * The launch options that start the executable `installedChromium` chose: its `executablePath`, or none for
 * Playwright's own launch.
 */
export const executableOptions = (executable: Option.Option<string>): ExecutableOptions => {
  return Option.match(executable, {
    onNone: Function.constant({}),
    onSome: (executablePath) => {
      return {
        executablePath,
      };
    },
  });
};
