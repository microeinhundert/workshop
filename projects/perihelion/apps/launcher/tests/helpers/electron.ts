import { findPackageJSON } from 'node:module';

import { inject } from '@effect/vitest';
import { Config, Effect, FileSystem, Option, Path } from 'effect';

/**
 * The file in which Electron's package names its program once it is downloaded.
 */
const PATH_FILE = 'path.txt';

/**
 * Whether a window that is zoomed keeps to its largest size, at once: on Linux the
 * window manager zooms it, a moment later and past that size where it likes.
 */
export const KEEPS_ZOOM = process.platform !== 'linux';

/**
 * Whether the machine has a screen for a window: every one but a
 * Linux machine without a display server, as a runner of the CI is.
 */
const hasScreen = Effect.gen(function* () {
  const display = yield* Config.option(Config.String('DISPLAY'));

  return process.platform !== 'linux' || Option.isSome(display);
});

/**
 * The path of Electron's program, `null` where it is not downloaded or the machine has no screen to open a window on.
 * Electron's own way to ask for it downloads it where it is missing, which a test must not.
 */
export const probeElectron = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  // Vitest runs a global setup where `import.meta.resolve` is not supported.
  const manifest = yield* Effect.fromNullishOr(findPackageJSON('electron', import.meta.url));
  const folder = path.dirname(manifest);
  const isDownloaded = yield* fileSystem.exists(path.join(folder, PATH_FILE));
  const canShow = yield* hasScreen;

  if (!isDownloaded || !canShow) {
    return null;
  }

  const program = yield* fileSystem.readFileString(path.join(folder, PATH_FILE));

  return path.join(folder, 'dist', program);
});

/**
 * The path of Electron's program, none where this machine cannot run it.
 */
export const electronPath = (): Option.Option<string> => {
  return Option.fromNullOr(inject('electronPath'));
};
