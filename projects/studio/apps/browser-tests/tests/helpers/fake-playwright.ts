import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Function, Match, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How the fake `playwright` answers `install --dry-run ffmpeg`: `hollow`, `installed` and `missing` print the install
 * location as the pinned Playwright does (`installed` leaves a build with its executable there, `hollow` an empty
 * folder), `unlocated` prints no location and `failing` exits with code 1.
 */
export type PlaywrightBehaviour = 'failing' | 'hollow' | 'installed' | 'missing' | 'unlocated';

/**
 * A `playwright` that answers `install --dry-run ffmpeg` as the behaviour says, with `location` as the folder it
 * installs the ffmpeg build into.
 */
const fakeScript = (location: string, behaviour: PlaywrightBehaviour) => {
  return Match.value(behaviour).pipe(
    Match.when('failing', Function.constant("#!/bin/sh\necho 'browsers are not installable here' >&2\nexit 1\n")),
    Match.when('unlocated', Function.constant("#!/bin/sh\necho 'nothing to install'\n")),
    Match.whenOr('hollow', 'installed', 'missing', () => {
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
});

/**
 * A fake `playwright` whose ffmpeg install location is `location`, and a temporary folder, removed with the scope, that
 * holds a build when the behaviour is `installed`: `provide` runs an effect, and the services it builds, with the fake in place of
 * Playwright, and `location` is where the build is, or would be.
 */
export const fakePlaywright = Effect.fnUntraced(function* (behaviour: PlaywrightBehaviour) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const folder = yield* temporaryDirectory();
  const location = path.join(folder, 'ffmpeg-1013');
  const playwright = path.join(folder, 'playwright');

  yield* fileSystem.writeFileString(playwright, fakeScript(location, behaviour), {
    mode: 0o755,
  });

  yield* stockInstallFolder(location, behaviour);

  return {
    location,
    provide: Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerWithPlaywright(childProcessSpawner, playwright)),
  };
});

/**
 * Runs the effect, and the services it builds, with a `playwright` that answers as the behaviour says, so a command that
 * checks the ffmpeg build first runs without the machine's own Playwright.
 */
export const withPlaywright = <Success, Failure, Requirements>(behaviour: PlaywrightBehaviour, effect: Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.flatMap(fakePlaywright(behaviour), (playwright) => {
    return playwright.provide(effect);
  });
};
