import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, FileSystem, Function, Match, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { BROWSERS_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';

/**
 * How the fake `playwright` answers `install --dry-run ffmpeg`: `hollow`, `installed` and `missing` print the install
 * location as the pinned Playwright does (`installed` leaves a build with its executable there, `hollow` an empty
 * folder, `older` no build there but an `ffmpeg-1011` with its executable and a `chromium-1243` beside it), `unlocated`
 * prints no location and `failing` exits with code 1.
 */
export type PlaywrightBehaviour = 'failing' | 'hollow' | 'installed' | 'missing' | 'older' | 'unlocated';

/**
 * A `playwright` that answers `install --dry-run ffmpeg` as the behaviour says, with `location` as the folder it
 * installs the ffmpeg build into.
 */
const fakeScript = (location: string, behaviour: PlaywrightBehaviour) => {
  return Match.value(behaviour).pipe(
    Match.when('failing', Function.constant("#!/bin/sh\necho 'browsers are not installable here' >&2\nexit 1\n")),
    Match.when('unlocated', Function.constant("#!/bin/sh\necho 'nothing to install'\n")),
    Match.whenOr('hollow', 'installed', 'missing', 'older', () => {
      return unindent`
        #!/bin/sh
        echo 'FFmpeg (playwright ffmpeg v1013)'
        echo '  Install location:    ${location}'
        echo '  Download url:        https://cdn.playwright.dev/builds/ffmpeg/1013/ffmpeg-linux.zip'
      `;
    }),
    Match.exhaustive,
  );
};

/**
 * A spawner that runs the fake `playwright` at `playwright` for every `playwright` command and every other command as
 * `spawner` does.
 */
const spawnerWithPlaywright = (spawner: (typeof ChildProcessSpawner.ChildProcessSpawner)['Service'], playwright: string) => {
  return ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && command.command === 'playwright') {
      return spawner.spawn(
        ChildProcess.make(playwright, command.args, {
          ...command.options,
        }),
      );
    }

    return spawner.spawn(command);
  });
};

/**
 * Leaves an older ffmpeg build with its executable, and a Chromium build, beside `location`.
 */
const stockOlderBuilds = Effect.fnUntraced(function* (location: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const shipped = path.join(path.dirname(location), 'ffmpeg-1011');

  yield* fileSystem.makeDirectory(shipped);
  yield* fileSystem.writeFileString(path.join(shipped, 'ffmpeg-linux'), '');
  yield* fileSystem.makeDirectory(path.join(path.dirname(location), 'chromium-1243'));
});

/**
 * Leaves what the behaviour says is installed at `location`: nothing, an empty folder or a folder with the ffmpeg
 * executable.
 */
const stockInstallFolder = Effect.fnUntraced(function* (location: string, behaviour: PlaywrightBehaviour) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (behaviour === 'installed' || behaviour === 'hollow') {
    yield* fileSystem.makeDirectory(location);
  }

  if (behaviour === 'installed') {
    yield* fileSystem.writeFileString(path.join(location, 'ffmpeg-linux'), '');
  }

  if (behaviour === 'older') {
    yield* stockOlderBuilds(location);
  }
});

/**
 * The configuration of the process, except that the synthesized browsers folder is built in `folder`.
 */
const browsersIn = (folder: string) => {
  return ConfigProvider.orElse(
    ConfigProvider.fromUnknown({
      [BROWSERS_FOLDER_VARIABLE]: folder,
    }),
    ConfigProvider.fromEnv(),
  );
};

/**
 * Where the synthesized browsers folder is built: in a temporary folder of its own (`temporary`, the default), or in
 * the folder the fake build is installed in, which is then the real browsers folder itself (`real`).
 */
export type BrowsersPlacement = 'real' | 'temporary';

/**
 * The configuration of the process, with the synthesized browsers folder where the placement says: in `browsers` or in
 * `real`, the real browsers folder.
 */
const configurationOf = (placement: BrowsersPlacement, real: string, browsers: string) => {
  return Match.value(placement).pipe(
    Match.when('real', () => {
      return browsersIn(real);
    }),
    Match.when('temporary', () => {
      return browsersIn(browsers);
    }),
    Match.exhaustive,
  );
};

/**
 * Writes the fake `playwright` script into a temporary folder of its own and returns its path.
 */
const writeScript = Effect.fnUntraced(function* (location: string, behaviour: PlaywrightBehaviour) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const scripts = yield* temporaryDirectory();
  const playwright = path.join(scripts, 'playwright');

  yield* fileSystem.writeFileString(playwright, fakeScript(location, behaviour), {
    mode: 0o755,
  });

  return playwright;
});

/**
 * A fake `playwright` whose ffmpeg install location is `location`, and a temporary folder, removed with the scope, that
 * stands for the real browsers folder and holds a build when the behaviour is `installed` (the fake script itself lies
 * in a temporary folder of its own, so no listing of the real folder carries it): `provide` runs an effect, and the
 * services it builds, with the fake in place of Playwright, `location` is where the build is, or would be, and
 * `browsers` the temporary folder the synthesized browsers folder is built in unless the placement says otherwise.
 */
export const fakePlaywright = Effect.fnUntraced(function* (behaviour: PlaywrightBehaviour, placement: BrowsersPlacement = 'temporary') {
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const folder = yield* temporaryDirectory();
  const location = path.join(folder, 'ffmpeg-1013');
  const playwright = yield* writeScript(location, behaviour);
  const browsers = yield* temporaryDirectory();

  yield* stockInstallFolder(location, behaviour);

  return {
    browsers,
    location,
    provide: <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
      return effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerWithPlaywright(childProcessSpawner, playwright)), Effect.provideService(ConfigProvider.ConfigProvider, configurationOf(placement, folder, browsers)));
    },
  };
});

/**
 * Runs the effect, and the services it builds, with a `playwright` that answers as the behaviour says, so a command
 * that checks the ffmpeg build first runs without the machine's own Playwright.
 */
export const withPlaywright = <Success, Failure, Requirements>(behaviour: PlaywrightBehaviour, effect: Effect.Effect<Success, Failure, Requirements>, placement: BrowsersPlacement = 'temporary') => {
  return Effect.flatMap(fakePlaywright(behaviour, placement), (playwright) => {
    return playwright.provide(effect);
  });
};
