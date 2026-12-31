import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem } from 'effect';

import { placeScore } from '#src/features/served-folder/lib/place-score.ts';
import { idOf } from '#tests/helpers/served-files.ts';
import { scoredFolder, scoreFor } from '#tests/helpers/served-folders.ts';

/**
 * Why the Score `nightdrive` of a folder with the files cannot be played.
 */
const refusalOf = Effect.fnUntraced(function* (files: { readonly [path: string]: string }) {
  const folder = yield* temporaryDirectory(files);
  const failure = yield* Effect.flip(placeScore(folder, 'nightdrive'));

  return failure.message;
});

layer(NodeServices.layer)('A Score of a folder', (it) => {
  it.effect('is found with the Track it names and the music beside that one’s sound, whatever the Track is called', () => {
    return Effect.gen(function* () {
      const track = yield* idOf('the sound');
      const music = yield* idOf('the music');
      const text = yield* scoreFor(track);
      const score = yield* idOf(text);

      const folder = yield* temporaryDirectory({
        'scores/another.json': '{"Track":"another"}',
        'scores/nightdrive.json': text,
        'tracks/another/music.json': 'another music',
        'tracks/another/sound.wav': 'another sound',
        'tracks/the drive/music.json': 'the music',
        'tracks/the drive/sound.wav': 'the sound',
      });

      const placed = yield* placeScore(folder, 'nightdrive');

      assert.deepStrictEqual(placed, {
        music,
        score,
        track,
      });
    });
  });

  it.effect('is refused where the folder lacks the Score, its Track or that one’s music, or it names no Track', () => {
    return Effect.gen(function* () {
      const track = yield* idOf('the sound');
      const text = yield* scoreFor(track);

      const noScore = yield* refusalOf({
        'scores/another.json': text,
      });

      const noTrack = yield* refusalOf({
        'scores/nightdrive.json': text,
        'tracks/nightdrive/sound.wav': 'another sound',
      });

      const noMusic = yield* refusalOf({
        'scores/nightdrive.json': text,
        'tracks/nightdrive/sound.wav': 'the sound',
      });

      const unnamed = yield* refusalOf({
        'scores/nightdrive.json': '{}',
      });

      assert.include(noScore, 'holds no Score nightdrive: it would be the file scores/nightdrive.json.');
      assert.include(noTrack, `holds no Track with the ID ${track}`);
      assert.include(noMusic, 'holds no tracks/nightdrive/music.json');
      assert.include(unnamed, 'names no Track');
    });
  });

  it.effect('takes the music from whichever Track with its sound has one, and is refused where two differ', () => {
    return Effect.gen(function* () {
      const track = yield* idOf('the sound');
      const music = yield* idOf('the music');
      const text = yield* scoreFor(track);

      const files = {
        'scores/nightdrive.json': text,
        'tracks/a copy/sound.wav': 'the sound',
        'tracks/nightdrive/music.json': 'the music',
        'tracks/nightdrive/sound.wav': 'the sound',
      };

      const folder = yield* temporaryDirectory(files);
      const placed = yield* placeScore(folder, 'nightdrive');

      const differing = yield* refusalOf({
        ...files,
        'tracks/a copy/music.json': 'an older music',
      });

      assert.strictEqual(placed.music, music);
      assert.include(differing, 'tracks/a copy/music.json and tracks/nightdrive/music.json');
    });
  });

  it.effect('is refused where a file of the folder cannot be read, saying which and why', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder } = yield* scoredFolder;

      yield* fileSystem.chmod(`${folder}/tracks/nightdrive/sound.wav`, 0o000);

      const failure = yield* Effect.flip(placeScore(folder, 'nightdrive'));

      assert.include(failure.message, 'PermissionDenied');
      assert.include(failure.message, 'tracks/nightdrive/sound.wav');
    });
  });
});
