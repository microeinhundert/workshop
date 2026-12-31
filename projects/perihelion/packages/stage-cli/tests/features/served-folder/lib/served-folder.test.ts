import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer } from 'effect';

import { serveFolder } from '#src/features/served-folder/lib/served-folder.ts';
import { idOf } from '#tests/helpers/served-files.ts';
import { printedLines, SERVED_FILES, serving } from '#tests/helpers/served-folders.ts';

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('A folder that is served to a Stage', (it) => {
  it.effect('gives each Track and each Score by its ID, and prints the IDs', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched } = yield* serving(folder);
      const track = yield* idOf('the sound');
      const score = yield* idOf('the score');
      const sound = yield* fetched(`/tracks/${track}/sound.wav`);
      const music = yield* fetched(`/tracks/${track}/music.json`);
      const cues = yield* fetched(`/scores/${score}.json`);
      const printed = yield* printedLines;

      assert.deepStrictEqual([sound, music, cues], ['the sound', 'the music', 'the score']);
      assert.deepStrictEqual(printed, [`Track ${track} tracks/nightdrive`, `Score ${score} scores/nightdrive.json`]);
    });
  });

  it.effect('gives nothing else, by its hash or by another kind of address', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched } = yield* serving(folder);
      const track = yield* idOf('the sound');
      const score = yield* idOf('the score');
      const notes = yield* idOf('notes');
      const stray = yield* idOf('a stray');

      const answers = yield* Effect.forEach(
        [`/scores/${track}.json`, `/tracks/${score}/sound.wav`, `/scores/${notes}.json`, `/tracks/${stray}/sound.wav`, `/${track}/welcome.wav`, '/notes.txt', '/tracks/nightdrive/sound.wav', '/scores/..%2Fnotes.txt'],
        fetched,
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.dedupe(answers), ['404']);
    });
  });

  it.effect('gives a file that changed by another ID, and by the one before no more', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, lookedAgain } = yield* serving(folder);
      const before = yield* idOf('the score');
      const after = yield* idOf('a longer score');

      yield* writeFiles(folder, {
        'scores/nightdrive.json': 'a longer score',
      });

      const atOnce = yield* fetched(`/scores/${before}.json`);

      yield* lookedAgain;

      const old = yield* fetched(`/scores/${before}.json`);
      const now = yield* fetched(`/scores/${after}.json`);
      const printed = yield* printedLines;

      assert.deepStrictEqual([atOnce, old, now], ['404', '404', 'a longer score']);
      assert.deepStrictEqual(Array.drop(printed, 2), [`Score ${after} scores/nightdrive.json`]);
    });
  });

  it.effect('gives the music of a Track as it is now, and none once the sound is another', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched } = yield* serving(folder);
      const track = yield* idOf('the sound');

      yield* writeFiles(folder, {
        'tracks/nightdrive/music.json': 'the corrected music',
      });

      const corrected = yield* fetched(`/tracks/${track}/music.json`);

      yield* writeFiles(folder, {
        'tracks/nightdrive/sound.wav': 'another sound',
      });

      const orphaned = yield* fetched(`/tracks/${track}/music.json`);

      assert.deepStrictEqual([corrected, orphaned], ['the corrected music', '404']);
    });
  });

  it.effect('gives what comes later, and what is gone no more, and says nothing where nothing changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, lookedAgain } = yield* serving(folder);
      const track = yield* idOf('the sound');
      const late = yield* idOf('a late sound');

      yield* lookedAgain;

      const unchanged = yield* printedLines;

      yield* fileSystem.remove(`${folder}/tracks/nightdrive`, {
        recursive: true,
      });
      yield* writeFiles(folder, {
        'tracks/unfinished/sound.wav': 'a late sound',
      });
      yield* lookedAgain;

      const gone = yield* fetched(`/tracks/${track}/sound.wav`);
      const come = yield* fetched(`/tracks/${late}/sound.wav`);
      const printed = yield* printedLines;

      assert.lengthOf(unchanged, 2);
      assert.deepStrictEqual([gone, come], ['404', 'a late sound']);
      assert.deepStrictEqual(Array.drop(printed, 2), [`Track ${late} tracks/unfinished`]);
    });
  });

  it.effect('keeps what it held while something in it cannot be read', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, lookedAgain } = yield* serving(folder);
      const score = yield* idOf('the score');
      const late = yield* idOf('a late score');

      yield* writeFiles(folder, {
        'scores/late.json': 'a late score',
      });
      yield* fileSystem.chmod(`${folder}/scores/late.json`, 0o000);
      yield* lookedAgain;
      yield* lookedAgain;

      const kept = yield* fetched(`/scores/${score}.json`);

      yield* fileSystem.chmod(`${folder}/scores/late.json`, 0o600);
      yield* lookedAgain;

      const readable = yield* fetched(`/scores/${late}.json`);

      assert.deepStrictEqual([kept, readable], ['the score', 'a late score']);
    });
  });

  it.effect('is refused where it holds no Track and no Score, saying where they have to lie', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'nightdrive.wav': 'a sound',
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
