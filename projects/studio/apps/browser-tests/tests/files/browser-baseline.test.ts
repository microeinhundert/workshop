import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The Site's committed browser references, which `capture` writes and `verify` reads, relative to this package.
 */
const SCREENSHOTS = '../site/tests/browser/screenshots';

layer(NodeServices.layer)('The committed browser baseline', (it) => {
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
});
