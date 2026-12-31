import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer } from 'effect';

import { serveFolder, serveFolderAsItStands } from '#src/features/served-folder/lib/served-folder.ts';
import { fetchedFrom, idOf } from '#tests/helpers/served-files.ts';
import { printedIds, scoredFolder, scoreFor, SERVED_FILES, serving } from '#tests/helpers/served-folders.ts';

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

  it.effect('may hold music alone, whose sound comes later', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'tracks/late/music.json': 'the music',
      });

      yield* serving(folder);

      const music = yield* idOf('the music');
      const printed = yield* printedIds;

      assert.deepStrictEqual(printed, [`Music ${music} tracks/late/music.json`]);
    });
  });

  it.effect('has every file under its ID from the start where it is served as it stands', () => {
    return Effect.gen(function* () {
      const { folder, music, score, track } = yield* scoredFolder;
      const variables = yield* serveFolderAsItStands(folder);
      const port = variables[STAGE_PORT_VARIABLE];
      const sound = yield* fetchedFrom(port, `/tracks/${track}/sound.wav`);
      const heard = yield* fetchedFrom(port, `/music/${music}.json`);
      const lights = yield* fetchedFrom(port, `/scores/${score}.json`);
      const text = yield* scoreFor(track);

      assert.deepStrictEqual([sound, heard, lights], ['the sound', 'the music', text]);
    });
  });

  it.effect('is refused where it holds no Track and no Score, saying where they have to lie', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'nightdrive.wav': 'a sound',
        'scores/._nightdrive.json': 'what macOS writes beside a file on a disk of another system',
        'tracks/.trash/sound.wav': 'a sound that was thrown away',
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
