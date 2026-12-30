import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { launcherProjectIn } from '#src/shared/api/launcher-project.ts';
import { LAUNCHER_FOLDER } from '#tests/helpers/launcher-electron.ts';

layer(NodeServices.layer)('launcherProjectIn', (it) => {
  it.effect('reads the version of the Launcher and that of its Electron, which its manifest pins exactly', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { electron, folder, version } = yield* launcherProjectIn(LAUNCHER_FOLDER);

      assert.strictEqual(folder, path.resolve(LAUNCHER_FOLDER));
      assert.match(version, /^\d+\.\d+\.\d+$/u);
      assert.match(electron, /^\d+\.\d+\.\d+$/u);
    });
  });

  it.effect('refuses the folder of another package, and says where to run the command', () => {
    return Effect.gen(function* () {
      const other = yield* temporaryDirectory({
        'package.json': '{ "name": "another", "version": "1.0.0", "devDependencies": { "electron": "45.0.0" } }',
      });

      const { message } = yield* Effect.flip(launcherProjectIn(other));

      assert.include(message, `${other} does not hold the Launcher: run the command in projects/perihelion/apps/launcher.`);
    });
  });

  it.effect('refuses a folder without a manifest', () => {
    return Effect.gen(function* () {
      const empty = yield* temporaryDirectory();
      const { _tag } = yield* Effect.flip(launcherProjectIn(empty));

      assert.strictEqual(_tag, 'LauncherProjectMissing');
    });
  });
});
