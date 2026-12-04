import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, Record } from 'effect';

import { prepareResultsFolder, readManifest } from '#src/features/results/api/results-folder.ts';
import { MANIFEST_FILE } from '#src/features/results/model/manifest.ts';

/**
 * A folder that holds the given files, each with placeholder content.
 */
const folderWith = (names: readonly string[]) => {
  return temporaryDirectory(
    Record.fromIterableWith(names, (name) => {
      return [name, 'content'];
    }),
  );
};

layer(NodeServices.layer)('Results folder', (it) => {
  it.effect('empties the folder of an earlier run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* folderWith([MANIFEST_FILE, 'case.mp4']);

      yield* prepareResultsFolder(folder);

      const entries = yield* fileSystem.readDirectory(folder);
      assert.deepStrictEqual(entries, []);
    });
  });

  it.effect('creates a missing folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* folderWith([]);
      const folder = path.join(parent, 'results');

      yield* prepareResultsFolder(folder);

      const exists = yield* fileSystem.exists(folder);
      assert.isTrue(exists);
    });
  });

  it.effect('refuses a folder that holds files but no manifest, and leaves them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* folderWith(['package.json']);

      const failure = yield* Effect.flip(prepareResultsFolder(folder));

      assert.strictEqual(failure.message, `${folder} holds files but no ${MANIFEST_FILE}, so no run wrote it; name an empty folder or one a run wrote.`);
      const entries = yield* fileSystem.readDirectory(folder);
      assert.deepStrictEqual(entries, ['package.json']);
    });
  });

  it.effect('refuses to read a manifest that is not one a run wrote', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        [MANIFEST_FILE]: '{"cases": "not a list"}',
      });

      const failure = yield* Effect.flip(readManifest(folder));

      assert.strictEqual(failure.message, `${path.join(folder, MANIFEST_FILE)} is not a manifest the run command wrote.`);
      assert.isNotEmpty(failure.output);
    });
  });
});
