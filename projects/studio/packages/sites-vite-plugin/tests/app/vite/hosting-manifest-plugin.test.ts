import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { copyHostingManifest } from '#src/app/vite/hosting-manifest-plugin.ts';

/**
 * The hosting manifest of the test project.
 */
const MANIFEST = '{"type":"server"}\n';

/**
 * A project with a hosting manifest and a stale file in an earlier build's `dist/.openai/`; its root.
 */
const builtProject = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();

  yield* fileSystem.makeDirectory(path.join(root, '.openai'));
  yield* fileSystem.writeFileString(path.join(root, '.openai', 'hosting.json'), MANIFEST);
  yield* fileSystem.makeDirectory(path.join(root, 'dist', '.openai'), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(root, 'dist', '.openai', 'stale.json'), '{}');

  return root;
});

layer(NodeServices.layer)('Hosting manifest plugin', (it) => {
  it.effect('writes the hosting manifest into a fresh dist/.openai/', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtProject;

      yield* copyHostingManifest(root);

      const output = yield* fileSystem.readDirectory(path.join(root, 'dist', '.openai'));
      const manifest = yield* fileSystem.readFileString(path.join(root, 'dist', '.openai', 'hosting.json'));

      assert.deepStrictEqual(output, ['hosting.json']);
      assert.strictEqual(manifest, MANIFEST);
    });
  });
});
