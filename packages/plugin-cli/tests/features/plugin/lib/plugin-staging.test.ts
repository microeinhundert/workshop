import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { stagePlugin } from '#src/features/plugin/lib/plugin-staging.ts';
import { filesFixture, mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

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

  it.effect('copies the MCP servers of a portable plugin and only the manifests it holds', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture(NOISE);
      const parent = yield* filesFixture({});
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const staged = yield* stagePlugin(root, out);
      const copied = yield* filesBelow(out);
      const expected = ['mcp.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md'];

      assert.deepStrictEqual(Array.sort(staged, String.Order), expected);
      assert.deepStrictEqual(copied, expected);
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

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const kept = yield* fileSystem.exists(path.join(out, 'old.json'));

      assert.isTrue(kept);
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

  it.effect('removes what it copied when staging fails, so the next run finds the folder fresh', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        '.codex-plugin/plugin.json': '{}',
        'plugin.json': '{}',
        'skills/example/SKILL.md': '# Router',
      });

      const outside = yield* filesFixture({
        'secret.md': 'secret',
      });

      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const link = path.join(root, 'skills/example/link.md');
      yield* fileSystem.symlink(path.join(outside, 'secret.md'), link);
      const failure = yield* Effect.flip(stagePlugin(root, out));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      const left = yield* fileSystem.exists(out);

      assert.isFalse(left);

      yield* fileSystem.remove(link);

      const staged = yield* stagePlugin(root, out);

      assert.sameMembers([...staged], ['.codex-plugin/plugin.json', 'plugin.json', 'skills/example/SKILL.md']);
    });
  });

  it.effect('refuses a symbolic link instead of reading through it', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const outside = yield* filesFixture({
        'secret.md': 'secret',
      });

      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.symlink(path.join(outside, 'secret.md'), path.join(root, 'skills/example/references/link.md'));

      const failure = yield* Effect.flip(stagePlugin(root, out));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'symbolic link');

      const left = yield* fileSystem.exists(out);

      assert.isFalse(left);
    });
  });

  it.effect('refuses a symbolic link as the staging directory and leaves its destination alone', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const destination = yield* filesFixture({});
      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.symlink(destination, out);

      const failure = yield* Effect.flip(stagePlugin(root, out));

      const kept = yield* fileSystem.readLink(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'symbolic link');
      assert.strictEqual(kept, destination);
    });
  });

  it.effect('refuses a folder on the path of a manifest that is a symbolic link', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const outside = yield* filesFixture({
        'plugin.json': '{}',
      });

      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.remove(path.join(root, '.codex-plugin'), {
        recursive: true,
      });

      yield* fileSystem.symlink(outside, path.join(root, '.codex-plugin'));

      const failure = yield* Effect.flip(stagePlugin(root, out));
      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'symbolic links');
      assert.isFalse(left);
    });
  });

  it.effect('refuses an optional manifest that is a dangling symbolic link instead of leaving it out', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.remove(path.join(root, 'mcp.json'));
      yield* fileSystem.symlink(path.join(parent, 'missing.json'), path.join(root, 'mcp.json'));

      const failure = yield* Effect.flip(stagePlugin(root, out));
      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.strictEqual(failure.message, 'The plugin must not contain symbolic links: mcp.json');
      assert.isFalse(left);
    });
  });

  it.effect('refuses a staging directory that reaches the plugin through a symbolic link', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const parent = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.symlink(root, path.join(parent, 'alias'));

      const failure = yield* Effect.flip(stagePlugin(root, path.join(parent, 'alias', 'stage')));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'outside the plugin');
    });
  });

  it.effect('removes an existing empty staging directory when staging fails', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const outside = yield* filesFixture({
        'secret.md': 'secret',
      });

      const out = yield* filesFixture({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.symlink(path.join(outside, 'secret.md'), path.join(root, 'skills/example/link.md'));
      const failure = yield* Effect.flip(stagePlugin(root, out));
      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.isFalse(left);
    });
  });
});
