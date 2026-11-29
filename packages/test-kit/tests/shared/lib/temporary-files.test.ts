import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { readJson, temporaryDirectory, writeFiles } from '#src/shared/lib/temporary-files.ts';

layer(NodeServices.layer)('Temporary files', (it) => {
  it.effect('writes text as it is and JSON indented, creating the folders', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'notes/read-me.txt': 'plain',
        'settings.json': {
          strict: true,
        },
      });

      const text = yield* fileSystem.readFileString(path.join(root, 'notes/read-me.txt'));
      const json = yield* fileSystem.readFileString(path.join(root, 'settings.json'));

      assert.strictEqual(text, 'plain');
      assert.strictEqual(json, '{\n  "strict": true\n}\n');
    });
  });

  it.effect('reads back the JSON written into a directory', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      yield* writeFiles(root, {
        'deep/list.json': [1, 'two'],
      });

      const list = yield* readJson(root, 'deep/list.json');

      assert.deepStrictEqual(list, [1, 'two']);
    });
  });

  it.effect('removes the directory once its scope closes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* Effect.scoped(temporaryDirectory());

      const exists = yield* fileSystem.exists(root);

      assert.isFalse(exists);
    });
  });
});
