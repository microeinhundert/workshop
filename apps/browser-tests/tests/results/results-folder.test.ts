import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { MANIFEST_FILE } from '#src/results/manifest.ts';
import { prepareResultsFolder } from '#src/results/results-folder.ts';

/**
 * A folder that holds the given files, each with placeholder content.
 */
const folderWith = Effect.fnUntraced(function* (names: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.forEach(
    names,
    (name) => {
      return fileSystem.writeFileString(path.join(folder, name), 'content');
    },
    {
      concurrency: 1,
    },
  );

  return folder;
});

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
});
