import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ByteSize, Effect, FileSystem, Path } from 'effect';

import type { ReleaseFile } from '#src/features/config/model/release-files.ts';
import { archiveOf, ready, workspaceOf } from '#tests/helpers/release-file-workspace.ts';

layer(NodeServices.layer)('Release files', (it) => {
  it.effect('takes a file as it is, under its name at the version, with its size', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* workspaceOf({
        'dist/1.2.0/schema.json': '{}\n',
      });

      const file = yield* ready(root, {
        file: 'dist/{version}/schema.json',
        name: 'schema-{version}.json',
      });

      assert.deepStrictEqual(file, {
        file: path.join(root, 'dist/1.2.0/schema.json'),
        name: 'schema-1.2.0.json',
        size: ByteSize.bytes(3),
      });
    });
  });

  it.effect.each([
    {
      file: 'dist',
      message: '`dist` is a folder, and `schema.json` attaches one file as it is',
      title: 'a folder',
    },
    {
      file: 'dist/missing.json',
      message: '`dist/missing.json`, which `schema.json` is, is not there',
      title: 'a missing file',
    },
    {
      file: 'dist/empty.json',
      message: '`dist/empty.json`, which `schema.json` is, is empty',
      title: 'an empty file',
    },
  ])('refuses to attach $title', ({ file, message }) => {
    return Effect.gen(function* () {
      const root = yield* workspaceOf({
        'dist/empty.json': '',
      });

      const failure = yield* ready(root, {
        file,
        name: 'schema.json',
      }).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ReleaseFileRefused');
      assert.include(failure.message, message);
    });
  });

  it.effect('names the build script that should have written what is missing', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceOf({});

      const failure = yield* ready(root, {
        ...archiveOf('dist/widgets'),
        buildScript: 'compile',
      }).pipe(Effect.flip);

      assert.include(failure.fix, '`npm run compile`');
    });
  });

  it.effect('refuses a file of 2 GiB or more, and takes one a byte smaller', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* workspaceOf({
        'large.bin': 'a',
      });

      const large: ReleaseFile = {
        file: 'large.bin',
        name: 'large.bin',
      };

      // A hole, not bytes: the file takes no room on the disk.
      yield* fileSystem.truncate(path.join(root, 'large.bin'), 2 ** 31);
      const failure = yield* ready(root, large).pipe(Effect.flip);

      yield* fileSystem.truncate(path.join(root, 'large.bin'), 2 ** 31 - 1);
      const taken = yield* ready(root, large);

      assert.strictEqual(failure.message, '`large.bin` is 2 GiB as it would be uploaded, and GitHub takes only files under 2 GiB.');
      assert.isTrue(ByteSize.equals(taken.size, ByteSize.bytes(2 ** 31 - 1)));
    });
  });
});
