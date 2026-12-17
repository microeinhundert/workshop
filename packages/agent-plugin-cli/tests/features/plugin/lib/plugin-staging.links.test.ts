import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { PLATFORMS } from '#src/app/platforms.ts';
import { type StageOptions, stagePlugin } from '#src/features/plugin/lib/plugin-staging.ts';
import { mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * Stages a plugin whose platform its manifest marks.
 */
const CHATGPT: StageOptions = {
  platform: Option.none(),
  platforms: PLATFORMS,
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin staging of symbolic links', (it) => {
  it.effect('refuses a symbolic link instead of reading through it', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const outside = yield* temporaryDirectory({
        'secret.md': 'secret',
      });

      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.symlink(path.join(outside, 'secret.md'), path.join(root, 'skills/example/references/link.md'));

      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'symbolic link');

      const left = yield* fileSystem.exists(out);

      assert.isFalse(left);
    });
  });

  it.effect('refuses a symbolic link as the staging directory and leaves its destination alone', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const destination = yield* temporaryDirectory({});
      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.symlink(destination, out);

      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));

      const kept = yield* fileSystem.readLink(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'symbolic link');
      assert.strictEqual(kept, destination);
    });
  });

  it.effect('refuses a folder on the path of a manifest that is a symbolic link', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const outside = yield* temporaryDirectory({
        'plugin.json': '{}',
      });

      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.remove(path.join(root, '.codex-plugin'), {
        recursive: true,
      });

      yield* fileSystem.symlink(outside, path.join(root, '.codex-plugin'));

      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));
      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'symbolic links');
      assert.isFalse(left);
    });
  });

  it.effect('refuses an optional manifest that is a dangling symbolic link instead of leaving it out', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      yield* fileSystem.remove(path.join(root, 'mcp.json'));
      yield* fileSystem.symlink(path.join(parent, 'missing.json'), path.join(root, 'mcp.json'));

      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));
      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.strictEqual(failure.message, 'The plugin must not contain symbolic links: mcp.json');
      assert.isFalse(left);
    });
  });

  it.effect('refuses a staging directory that reaches the plugin through a symbolic link', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.symlink(root, path.join(parent, 'alias'));

      const failure = yield* Effect.flip(stagePlugin(root, path.join(parent, 'alias', 'stage'), CHATGPT));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'outside the plugin');
    });
  });

  it.effect('refuses a symbolic link before copying, leaving an existing empty staging directory as it was', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const outside = yield* temporaryDirectory({
        'secret.md': 'secret',
      });

      const out = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.symlink(path.join(outside, 'secret.md'), path.join(root, 'skills/example/link.md'));
      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));
      const left = yield* fileSystem.readDirectory(out);

      assert.strictEqual(failure.message, 'The plugin must not contain symbolic links: skills/example/link.md');
      assert.deepStrictEqual(left, []);
    });
  });
});
