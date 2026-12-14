import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { directoryFiles } from '#src/shared/api/directory-files.ts';
import { unreadableDirectory } from '#tests/helpers/unreadable-directory.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Directory files', (it) => {
  it.effect('includes nested hidden manifests and excludes installed dependencies', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.codex-plugin/plugin.json': '{}',
        'node_modules/ignored/broken.json': 'invalid',
        'references/work.md': '# Work',
      });

      const path = yield* Path.Path;
      const files = yield* directoryFiles(root);

      const relative = Array.map(files, (file) => {
        return path.relative(root, file);
      });

      assert.deepStrictEqual(Array.sort(relative, String.Order), ['.codex-plugin/plugin.json', 'references/work.md']);
    });
  });

  it.effect('fails when a descendant directory cannot be read', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'blocked/broken.json': 'invalid',
      });

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const denied = unreadableDirectory(fileSystem, path.join(root, 'blocked'));
      const failure = yield* directoryFiles(root).pipe(Effect.provideService(FileSystem.FileSystem, denied), Effect.flip);
      assert.strictEqual(failure.reason._tag, 'PermissionDenied');
    });
  });
});
