import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ByteSize, Effect, Layer, Number, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { FreeSpace } from '#src/shared/api/free-space.ts';

/**
 * How far two readings of a disk that others write to may lie apart.
 */
const DRIFT = ByteSize.toNumberUnsafe(ByteSize.gibibytes(1));

/**
 * The free bytes in what `df -Pk` prints: the number of kibibytes before the share that is used.
 */
const freeBytes = (printed: string) => {
  return pipe(
    printed,
    String.match(/\s(\d+)\s+\d+%/u),
    Option.flatMap(Array.get(1)),
    Option.flatMap(Number.parse),
    Option.map((count) => {
      return ByteSize.toNumberUnsafe(ByteSize.kibibytes(count));
    }),
  );
};

layer(Layer.merge(NodeServices.layer, FreeSpace.layer))('FreeSpace', (it) => {
  it.effect('says how much room the disk of a folder has, as df does', () => {
    return Effect.gen(function* () {
      const freeSpace = yield* FreeSpace;
      const folder = yield* temporaryDirectory();
      const free = yield* freeSpace.bytesAt(folder);

      const { stdout } = yield* runProcess(
        ChildProcess.make('df', ['-Pk', folder], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );

      const expected = yield* Effect.fromOption(freeBytes(stdout));

      assert.approximately(free, expected, DRIFT);
    });
  });

  it.effect('fails where the folder is not there', () => {
    return Effect.gen(function* () {
      const freeSpace = yield* FreeSpace;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const missing = path.join(folder, 'missing');
      const { reason } = yield* Effect.flip(freeSpace.bytesAt(missing));

      assert.strictEqual(reason._tag, 'NotFound');
      assert.strictEqual(reason.method, 'statfs');
    });
  });
});
