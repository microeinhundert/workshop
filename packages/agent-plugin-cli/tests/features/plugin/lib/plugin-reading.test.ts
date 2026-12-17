import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { readPlugin } from '#src/features/plugin/lib/plugin-reading.ts';
import { type PackageEntry, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';
import { unreadableDirectory } from '#tests/helpers/unreadable-directory.ts';

/**
 * The path and type of each entry, which is what the checks read besides the bytes.
 */
const entryLinesOf = (entries: readonly PackageEntry[]) => {
  return Array.map(entries, (entry) => {
    return `${entry.type} ${entry.path}`;
  });
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('readPlugin', (it) => {
  it.effect("reads every entry in path order, and leaves out file metadata, installed dependencies and git's repository", () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '._plugin.json': 'apple double',
        '.DS_Store': 'finder',
        '.git/HEAD': 'ref: refs/heads/main',
        'package.json': '{}',
        'README.md': '# Workspace',
        'skills/__MACOSX/example/SKILL.md': 'archived',
        'skills/example/node_modules/dependency/index.js': 'module.exports = {};',
        'skills/example/references/._work.md': 'apple double',
      });

      const snapshot = yield* readPlugin(root);

      assert.deepStrictEqual(entryLinesOf(snapshot.entries), [
        'file .app.json',
        'directory .codex-plugin',
        'file .codex-plugin/plugin.json',
        'file README.md',
        'file package.json',
        'file plugin.json',
        'directory skills',
        'directory skills/example',
        'file skills/example/SKILL.md',
        'directory skills/example/references',
        'file skills/example/references/work.md',
      ]);

      assert.deepStrictEqual(textAt(snapshot, 'skills/example/references/work.md'), Option.some('# Saved work\n[Back](../SKILL.md#router)'));
    });
  });

  it.effect('records a symbolic link as a link without following it', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();

      const outside = yield* temporaryDirectory({
        'secret.md': 'secret',
      });

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.symlink(outside, path.join(root, 'assets'));
      const snapshot = yield* readPlugin(root);

      assert.include(entryLinesOf(snapshot.entries), 'symlink assets');
      assert.notInclude(entryLinesOf(snapshot.entries), 'file assets/secret.md');
    });
  });

  it.effect('lists a folder before a sibling whose name only extends it, in the order the test snapshots use', () => {
    return Effect.gen(function* () {
      const files = {
        'skills/a-c.md': 'sibling',
        'skills/a/b.md': 'nested',
      };

      const root = yield* temporaryDirectory(files);

      const snapshot = yield* readPlugin(root);
      const expected = yield* snapshotOf(files);

      assert.deepStrictEqual(entryLinesOf(snapshot.entries), ['directory skills', 'directory skills/a', 'file skills/a/b.md', 'file skills/a-c.md']);
      assert.deepStrictEqual(entryLinesOf(expected.entries), entryLinesOf(snapshot.entries));
    });
  });

  it.effect("reads a folder that no platform would package, since which entries ship is the platform's to say", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'README.md': '# Nothing to package',
      });

      const snapshot = yield* readPlugin(root);

      assert.deepStrictEqual(entryLinesOf(snapshot.entries), ['file README.md']);
    });
  });

  it.effect('fails with the reason when a folder cannot be read', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const denied = unreadableDirectory(fileSystem, path.join(root, 'skills'));
      const failure = yield* readPlugin(root).pipe(Effect.provideService(FileSystem.FileSystem, denied), Effect.flip);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'Could not read plugin');
      assert.include(failure.message, 'PermissionDenied');
    });
  });
});
