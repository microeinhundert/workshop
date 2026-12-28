import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, MutableRef } from 'effect';

import { wholeRemovalLayer } from '#src/shared/api/whole-removal.ts';

/**
 * The files of a machine on which no folder can be removed.
 */
const FAILING_LAYER = wholeRemovalLayer(() => {
  return Promise.reject(new Error('the disk is gone'));
});

/**
 * Removes a folder with all it holds.
 */
const removal = FileSystem.FileSystem.use((fileSystem) => {
  return fileSystem.remove('/somewhere/Shelf.app', {
    force: true,
    recursive: true,
  });
});

layer(NodeServices.layer)('wholeRemovalLayer', (it) => {
  it.effect('has the given function remove a folder with all it holds', () => {
    return Effect.gen(function* () {
      const removed = MutableRef.make<readonly string[]>([]);

      const recordingLayer = wholeRemovalLayer((folder) => {
        MutableRef.update(removed, Array.append(folder));

        return Promise.resolve();
      });

      yield* removal.pipe(provideBuilt(recordingLayer));

      deepStrictEqual(MutableRef.get(removed), ['/somewhere/Shelf.app']);
    });
  });

  it.effect('fails as a file system does where the function fails', () => {
    return Effect.gen(function* () {
      const { message, reason } = yield* removal.pipe(provideBuilt(FAILING_LAYER), Effect.flip);

      assert.strictEqual(reason._tag, 'Unknown');
      assert.include(message, 'the disk is gone');
    });
  });

  it.effect('leaves every other removal, and everything else, to the files of the machine', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'file.txt': 'a file\n',
      });

      /**
       * Removes the one file, and lists what is left.
       */
      const left = Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        yield* fileSystem.remove(`${folder}/file.txt`);

        return yield* fileSystem.readDirectory(folder);
      });

      const names = yield* left.pipe(provideBuilt(FAILING_LAYER));

      deepStrictEqual(names, []);
    });
  });
});
