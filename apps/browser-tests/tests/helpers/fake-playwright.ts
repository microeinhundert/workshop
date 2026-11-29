import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';

/**
 * A `playwright` that answers `install --dry-run ffmpeg` the way the pinned Playwright does, with `location` as the
 * folder it installs the ffmpeg build into.
 */
const fakeScript = (location: string) => {
  return `#!/bin/sh
echo 'FFmpeg (playwright ffmpeg v1013)'
echo '  Install location:    ${location}'
echo '  Download url:        https://cdn.playwright.dev/builds/ffmpeg/1013/ffmpeg-linux.zip'
`;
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
          forceKillAfter: TOOL_SHUTDOWN_GRACE,
        }),
      );
    }

    return spawner.spawn(command);
  });
};

/**
 * A fake `playwright` whose ffmpeg install location is `location`, and a temporary folder, removed with the scope, that
 * holds a build when `installed` is set: `provide` runs an effect, and the services it builds, with the fake in place of
 * Playwright, and `location` is where the build is, or would be.
 */
export const fakePlaywright = Effect.fnUntraced(function* (installed: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const folder = yield* temporaryDirectory();
  const location = path.join(folder, 'ffmpeg-1013');
  const playwright = path.join(folder, 'playwright');

  yield* fileSystem.writeFileString(playwright, fakeScript(location), {
    mode: 0o755,
  });

  if (installed) {
    yield* fileSystem.makeDirectory(location);
  }

  return {
    location,
    provide: Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerWithPlaywright(spawner, playwright)),
  };
});
