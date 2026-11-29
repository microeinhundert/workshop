import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { stagePlugin } from '#src/features/plugin/lib/plugin-staging.ts';
import { filesFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * Files a plugin folder holds that no release carries: workspace tooling and file metadata.
 */
const NOISE = {
  '._plugin.json': 'apple double',
  '.DS_Store': 'finder',
  '.turbo/cache.json': '{}',
  'node_modules/dependency/index.js': 'module.exports = {};',
  'package.json': '{}',
  'skills/__MACOSX/example/SKILL.md': 'archived',
  'skills/example/.DS_Store': 'finder',
  'skills/example/references/._work.md': 'apple double',
  'turbo.json': '{}',
};

/**
 * The files below a folder, relative to it and sorted.
 */
const filesBelow = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(root, {
    recursive: true,
  });

  const files = yield* Effect.filter(entries, (entry) => {
    return Effect.map(fileSystem.stat(path.join(root, entry)), (information) => {
      return information.type === 'File';
    });
  });

  return Array.sort(files, String.Order);
});

/**
 * What a staged example plugin holds.
 */
const STAGED = ['.app.json', '.codex-plugin/plugin.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md'];

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin staging', (it) => {
  it.effect('copies the manifests and the skills and leaves out workspace tooling and file metadata', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture(NOISE);
      const parent = yield* filesFixture({});
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const staged = yield* stagePlugin(root, out);

      const copied = yield* filesBelow(out);

      assert.deepStrictEqual(Array.sort(staged, String.Order), STAGED);
      assert.deepStrictEqual(copied, STAGED);
    });
  });

  it.effect('copies the bytes of every file', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* stagePlugin(root, path.join(parent, 'stage'));

      const staged = yield* fileSystem.readFile(path.join(parent, 'stage', 'skills/example/SKILL.md'));
      const original = yield* fileSystem.readFile(path.join(root, 'skills/example/SKILL.md'));

      assert.deepStrictEqual(staged, original);
    });
  });

  it.effect('stages into an existing empty directory', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const out = yield* filesFixture({});
      const staged = yield* stagePlugin(root, out);

      assert.sameMembers([...staged], STAGED);
    });
  });

  it.effect('refuses a directory that already holds files, since a stale file would ship', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const out = yield* filesFixture({
        'old.json': '{}',
      });

      const failure = yield* Effect.flip(stagePlugin(root, out));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'must be empty');
    });
  });

  it.effect('refuses a directory inside the plugin', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const path = yield* Path.Path;
      const failure = yield* Effect.flip(stagePlugin(root, path.join(root, 'stage')));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'outside the plugin');
    });
  });

  it.effect('fails with a diagnostic when a manifest is missing', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'skills/example/SKILL.md': '# Router',
      });

      const parent = yield* filesFixture({});
      const path = yield* Path.Path;
      const failure = yield* Effect.flip(stagePlugin(root, path.join(parent, 'stage')));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'Could not stage plugin');
    });
  });
});
