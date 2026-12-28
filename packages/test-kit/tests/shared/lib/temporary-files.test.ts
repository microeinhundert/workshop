import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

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

  it.effect('is the resolved path where the temporary folder is reached through a symbolic link, as `/var` is on macOS', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const real = yield* fileSystem.makeTempDirectoryScoped();
      const linkFolder = yield* fileSystem.makeTempDirectoryScoped();
      const link = path.join(linkFolder, 'link');
      yield* fileSystem.symlink(real, link);

      // A file system whose temporary folders are reached through a symbolic link, as macOS's are.
      const viaLink = FileSystem.FileSystem.of({
        ...fileSystem,
        makeTempDirectoryScoped: () => {
          return Effect.succeed(link);
        },
      });

      const root = yield* temporaryDirectory().pipe(Effect.provideService(FileSystem.FileSystem, viaLink));

      const resolved = yield* fileSystem.realPath(root);
      const resolvedReal = yield* fileSystem.realPath(real);

      assert.strictEqual(root, resolved);
      assert.isTrue(pipe(root, String.startsWith(resolvedReal)));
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
