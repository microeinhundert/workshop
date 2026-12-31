import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer } from 'effect';

import { serveFolder } from '#src/features/served-folder/lib/served-folder.ts';
import { idOf } from '#tests/helpers/served-files.ts';
import { printedIds, SERVED_FILES, serving } from '#tests/helpers/served-folders.ts';

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('A folder that is about to be served to a Stage', (it) => {
  it.effect('may hold a file that is still written, which gets its ID once it is whole', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'tracks/late/sound.wav': '',
      });

      const { settled } = yield* serving(folder);
      const whole = yield* idOf('a sound that is whole');
      const empty = yield* printedIds;

      yield* writeFiles(folder, {
        'tracks/late/sound.wav': 'a sound that is whole',
      });
      yield* settled;

      const printed = yield* printedIds;

      assert.deepStrictEqual(empty, []);
      assert.deepStrictEqual(printed, [`Track ${whole} tracks/late`]);
    });
  });

  it.effect('may hold a Track whose music is still written, of which it says so until it is whole', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'tracks/late/music.json': '',
        'tracks/late/sound.wav': 'the sound',
      });

      const { settled } = yield* serving(folder);
      const track = yield* idOf('the sound');

      yield* writeFiles(folder, {
        'tracks/late/music.json': 'the music',
      });
      yield* settled;

      const printed = yield* printedIds;

      assert.deepStrictEqual(printed, [`Track ${track} tracks/late (without its music.json, which is empty or still being written)`, `Track ${track} tracks/late`]);
    });
  });

  it.effect('is refused where it holds no Track and no Score, saying where they have to lie', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'nightdrive.wav': 'a sound',
        'tracks/nightdrive/music.json': 'music without a sound',
      });

      const failure = yield* serveFolder(folder).pipe(Effect.scoped, Effect.flip);

      assert.strictEqual(failure._tag, 'ServedFolderEmpty');
      assert.include(failure.message, `${folder} holds no Track and no Score.`);
      assert.include(failure.message, 'tracks/<name>/');
      assert.include(failure.message, 'scores/<name>.json');
    });
  });

  it.effect('is refused where it cannot be read, saying why', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);

      yield* fileSystem.chmod(`${folder}/scores/nightdrive.json`, 0o000);

      const failure = yield* serveFolder(folder).pipe(Effect.scoped, Effect.flip);

      assert.strictEqual(failure._tag, 'FolderNotServed');
      assert.include(failure.message, `${folder} cannot be served: PermissionDenied`);
    });
  });
});
