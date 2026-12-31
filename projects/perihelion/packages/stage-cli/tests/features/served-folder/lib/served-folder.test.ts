import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedText, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { idOf } from '#tests/helpers/served-files.ts';
import { printedIds, SERVED_FILES, serving } from '#tests/helpers/served-folders.ts';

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
      const printed = yield* printedIds;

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
      const { fetched, settled } = yield* serving(folder);
      const before = yield* idOf('the score');
      const after = yield* idOf('a longer score');

      yield* writeFiles(folder, {
        'scores/nightdrive.json': 'a longer score',
      });

      const atOnce = yield* fetched(`/scores/${before}.json`);

      yield* settled;

      const old = yield* fetched(`/scores/${before}.json`);
      const now = yield* fetched(`/scores/${after}.json`);
      const printed = yield* printedIds;

      assert.deepStrictEqual([atOnce, old, now], ['404', '404', 'a longer score']);
      assert.deepStrictEqual(Array.drop(printed, 2), [`Score ${after} scores/nightdrive.json`]);
    });
  });

  it.effect('gives corrected music by the same ID once it is whole, and none once the sound is another', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, settled } = yield* serving(folder);
      const track = yield* idOf('the sound');

      yield* writeFiles(folder, {
        'tracks/nightdrive/music.json': 'the corr',
      });

      const written = yield* fetched(`/tracks/${track}/music.json`);

      yield* writeFiles(folder, {
        'tracks/nightdrive/music.json': 'the corrected music',
      });
      yield* settled;

      const corrected = yield* fetched(`/tracks/${track}/music.json`);

      yield* writeFiles(folder, {
        'tracks/nightdrive/sound.wav': 'another sound',
      });

      const orphaned = yield* fetched(`/tracks/${track}/music.json`);

      assert.deepStrictEqual([written, corrected, orphaned], ['404', 'the corrected music', '404']);
    });
  });

  it.effect.each([
    {
      change: 'is gone',
      changed: (fileSystem: FileSystem.FileSystem, file: string) => {
        return fileSystem.remove(file);
      },
    },
    {
      change: 'cannot be read',
      changed: (fileSystem: FileSystem.FileSystem, file: string) => {
        return fileSystem.chmod(file, 0o000);
      },
    },
  ])('gives the copy of a file that $change by the ID they share', ({ changed }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        ...SERVED_FILES,
        'scores/copy.json': 'the score',
      });

      const { fetched } = yield* serving(folder);
      const score = yield* idOf('the score');

      yield* changed(fileSystem, `${folder}/scores/copy.json`);

      const copy = yield* fetched(`/scores/${score}.json`);

      assert.strictEqual(copy, 'the score');
    });
  });

  it.effect('gives what comes later, and what is gone no more, and says nothing where nothing changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, settled } = yield* serving(folder);
      const track = yield* idOf('the sound');
      const late = yield* idOf('a late sound');

      yield* settled;

      const unchanged = yield* printedIds;

      yield* fileSystem.remove(`${folder}/tracks/nightdrive`, {
        recursive: true,
      });
      yield* writeFiles(folder, {
        'tracks/unfinished/sound.wav': 'a late sound',
      });
      yield* settled;

      const gone = yield* fetched(`/tracks/${track}/sound.wav`);
      const come = yield* fetched(`/tracks/${late}/sound.wav`);
      const printed = yield* printedIds;

      assert.lengthOf(unchanged, 2);
      assert.deepStrictEqual([gone, come], ['404', 'a late sound']);
      assert.deepStrictEqual(Array.drop(printed, 2), [`Track ${late} tracks/unfinished`]);
    });
  });

  it.effect('gives a file its ID only once it is no longer written, and an empty one none', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { lookedAgain, settled } = yield* serving(folder);
      const whole = yield* idOf('a sound that is whole');

      yield* writeFiles(folder, {
        'tracks/late/sound.wav': '',
      });
      yield* settled;
      yield* writeFiles(folder, {
        'tracks/late/sound.wav': 'a sound',
      });
      yield* lookedAgain;
      yield* writeFiles(folder, {
        'tracks/late/sound.wav': 'a sound that is whole',
      });
      yield* lookedAgain;

      const written = yield* printedIds;

      yield* lookedAgain;

      const printed = yield* printedIds;

      assert.lengthOf(written, 2);
      assert.deepStrictEqual(Array.drop(printed, 2), [`Track ${whole} tracks/late`]);
    });
  });

  it.effect('says which of the Tracks with the same sound is served, whenever it is another', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, settled } = yield* serving(folder);
      const track = yield* idOf('the sound');

      yield* writeFiles(folder, {
        'tracks/fixed/music.json': 'the corrected music',
        'tracks/fixed/sound.wav': 'the sound',
      });
      yield* settled;

      const corrected = yield* fetched(`/tracks/${track}/music.json`);

      yield* fileSystem.remove(`${folder}/tracks/fixed`, {
        recursive: true,
      });
      yield* settled;

      const music = yield* fetched(`/tracks/${track}/music.json`);
      const printed = yield* printedIds;

      assert.deepStrictEqual([corrected, music], ['the corrected music', 'the music']);
      assert.deepStrictEqual(Array.drop(printed, 2), [`Track ${track} tracks/fixed`, `Track ${track} tracks/nightdrive (not served: its sound is the same as that of tracks/fixed, which is served with its own music.json)`, `Track ${track} tracks/nightdrive`]);
    });
  });

  it.effect('tells once of a file that cannot be read, and gives the others their IDs meanwhile', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, settled } = yield* serving(folder);
      const changed = yield* idOf('a longer score');
      const late = yield* idOf('a late score');

      yield* writeFiles(folder, {
        'scores/late.json': 'a late score',
        'scores/nightdrive.json': 'a longer score',
      });
      yield* fileSystem.chmod(`${folder}/scores/late.json`, 0o000);
      yield* settled;

      const meanwhile = yield* fetched(`/scores/${changed}.json`);
      const logged = yield* Effect.map(TestConsole.logLines, printedText);

      yield* fileSystem.chmod(`${folder}/scores/late.json`, 0o600);
      yield* settled;

      const readable = yield* fetched(`/scores/${late}.json`);

      assert.deepStrictEqual([meanwhile, readable], ['a longer score', 'a late score']);
      assert.lengthOf(String.split(logged, 'served_folder_unreadable'), 2);
    });
  });

  it.effect('keeps the Scores it held while their folder cannot be listed, and gives a changed Track its ID', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched, settled } = yield* serving(folder);
      const score = yield* idOf('the score');
      const track = yield* idOf('another sound');

      // It may be entered, so its files can be opened, but not listed.
      yield* fileSystem.chmod(`${folder}/scores`, 0o300);
      yield* writeFiles(folder, {
        'tracks/nightdrive/sound.wav': 'another sound',
      });
      yield* settled;

      const kept = yield* fetched(`/scores/${score}.json`);
      const changed = yield* fetched(`/tracks/${track}/sound.wav`);

      yield* fileSystem.chmod(`${folder}/scores`, 0o700);

      assert.deepStrictEqual([kept, changed], ['the score', 'another sound']);
    });
  });
});
