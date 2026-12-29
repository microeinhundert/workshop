import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/images';
import { Effect, FileSystem, String } from 'effect';

import { webPicture } from '#src/shared/api/web-picture.ts';

/**
 * A file with these bytes.
 */
const fileOf = Effect.fnUntraced(function* (bytes: Uint8Array) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* fileSystem.makeTempFileScoped();

  yield* fileSystem.writeFile(file, bytes);

  return file;
});

/**
 * A small PNG.
 */
const PICTURE = png({
  height: 2,
  width: 2,
});

layer(NodeServices.layer)('webPicture', (it) => {
  it.effect('gives a PNG as a WebP in Base64', () => {
    return Effect.gen(function* () {
      const file = yield* fileOf(PICTURE);
      const picture = yield* webPicture(file);

      // Base64 of `RIFF`, by which a WebP begins.
      assert.isTrue(String.startsWith(picture, 'UklGR'));
    });
  });

  it.effect('opens no file but a PNG', () => {
    return Effect.gen(function* () {
      const file = yield* fileOf(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'));
      const { message } = yield* Effect.flip(webPicture(file));

      assert.strictEqual(message, `${file} is no PNG.`);
    });
  });

  it.effect('fails with the name of a PNG that is cut off', () => {
    return Effect.gen(function* () {
      const file = yield* fileOf(PICTURE.subarray(0, 20));
      const { message } = yield* Effect.flip(webPicture(file));

      assert.include(message, `${file} could not be read as a picture`);
    });
  });
});
