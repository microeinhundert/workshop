import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Layer, Option, Path, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

import { recordedText } from '#src/features/capture/api/keep-unchanged.ts';

/**
 * The Site's committed browser references, which `capture` writes and `verify` reads, relative to this package.
 */
const SCREENSHOTS = '../site/tests/browser/screenshots';

/**
 * How many screenshots are hashed at once while the baseline is checked.
 */
const HASHING_CONCURRENCY = 8;

/**
 * How long checking every screenshot against its text may take: the baseline grows with every captured state, and the
 * root check runs this beside every other package's tests.
 */
const BASELINE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('The committed browser baseline', (it) => {
  it.effect('holds the text the page showed beside every committed screenshot', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const files = yield* fileSystem.readDirectory(path.resolve(SCREENSHOTS), {
        recursive: true,
      });

      const screenshots = Array.filter(files, String.endsWith('.png'));

      const withoutText = Array.filter(screenshots, (file) => {
        return !Array.contains(files, pipe(file, String.slice(0, -'.png'.length), String.concat('.txt')));
      });

      assert.isAbove(screenshots.length, 0);
      assert.deepStrictEqual(withoutText, []);
    });
  });

  it.effect(
    'holds every text as it was recorded with its screenshot',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const folder = path.resolve(SCREENSHOTS);

        const files = yield* fileSystem.readDirectory(folder, {
          recursive: true,
        });

        const unsealed = yield* Effect.filter(
          Array.filter(files, String.endsWith('.png')),
          (file) => {
            return Effect.map(
              recordedText({
                record: path.join(folder, pipe(file, String.slice(0, -'.png'.length), String.concat('.txt'))),
                screenshot: path.join(folder, file),
              }),
              Option.isNone,
            );
          },
          {
            concurrency: HASHING_CONCURRENCY,
          },
        );

        assert.deepStrictEqual(unsealed, []);
      });
    },
    BASELINE_TIMEOUT,
  );
});
