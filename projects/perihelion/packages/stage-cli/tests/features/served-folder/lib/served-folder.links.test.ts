import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedText, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { serveFolder } from '#src/features/served-folder/lib/served-folder.ts';
import { idOf } from '#tests/helpers/served-files.ts';
import { printedIds, SERVED_FILES, serving } from '#tests/helpers/served-folders.ts';

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('A folder with links that is served to a Stage', (it) => {
  it.effect('follows none of its files and its Tracks out of the folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const outside = yield* temporaryDirectory({
        'secret.json': 'a secret',
        'track/sound.wav': 'a secret sound',
      });

      const folder = yield* temporaryDirectory({
        ...SERVED_FILES,
        'tracks/linked/notes.txt': 'notes',
      });

      yield* fileSystem.symlink(`${outside}/secret.json`, `${folder}/scores/secret.json`);
      yield* fileSystem.symlink(`${outside}/secret.json`, `${folder}/tracks/linked/music.json`);
      yield* fileSystem.symlink(`${outside}/track`, `${folder}/tracks/secret`);
      yield* fileSystem.symlink(`${outside}/track/sound.wav`, `${folder}/tracks/linked/sound.wav`);

      const { fetched } = yield* serving(folder);
      const secret = yield* idOf('a secret');
      const sound = yield* idOf('a secret sound');
      const score = yield* fetched(`/scores/${secret}.json`);
      const music = yield* fetched(`/music/${secret}.json`);
      const track = yield* fetched(`/tracks/${sound}/sound.wav`);
      const printed = yield* printedIds;

      assert.deepStrictEqual([score, music, track], ['404', '404', '404']);
      assert.lengthOf(printed, 3);
    });
  });

  it.effect('follows none in place of its own two folders', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const outside = yield* temporaryDirectory(SERVED_FILES);

      const linked = yield* temporaryDirectory({
        'notes.txt': 'notes',
      });

      yield* fileSystem.symlink(`${outside}/scores`, `${linked}/scores`);
      yield* fileSystem.symlink(`${outside}/tracks`, `${linked}/tracks`);

      const failure = yield* serveFolder(linked).pipe(Effect.scoped, Effect.flip);

      assert.strictEqual(failure._tag, 'ServedFolderEmpty');
    });
  });

  it.effect.each([
    {
      moved: 'tracks/nightdrive',
    },
    {
      moved: 'tracks',
    },
  ])('gives nothing through one that took the place of $moved', ({ moved }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const outside = yield* temporaryDirectory({});
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { fetched } = yield* serving(folder);
      const track = yield* idOf('the sound');
      const grid = yield* idOf('the music');

      yield* fileSystem.rename(`${folder}/${moved}`, `${outside}/moved`);
      yield* fileSystem.symlink(`${outside}/moved`, `${folder}/${moved}`);

      const sound = yield* fetched(`/tracks/${track}/sound.wav`);
      const music = yield* fetched(`/music/${grid}.json`);

      assert.deepStrictEqual([sound, music], ['404', '404']);
    });
  });

  it.effect('prints no ID of what one leads to that took its own place, and says so once', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const outside = yield* temporaryDirectory({});
      const folder = yield* temporaryDirectory(SERVED_FILES);
      const { settled } = yield* serving(folder);

      yield* fileSystem.rename(folder, `${outside}/moved`);
      yield* writeFiles(`${outside}/moved`, {
        'scores/late.json': 'a late score',
      });
      yield* fileSystem.symlink(`${outside}/moved`, folder);
      yield* settled;

      const printed = yield* printedIds;
      const logged = yield* Effect.map(TestConsole.logLines, printedText);

      assert.lengthOf(printed, 3);
      assert.lengthOf(String.split(logged, 'served_folder_unreadable'), 2);
    });
  });

  it.effect('may itself be named by one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const outside = yield* temporaryDirectory({});
      const folder = yield* temporaryDirectory(SERVED_FILES);

      yield* fileSystem.symlink(folder, `${outside}/show`);

      const { fetched } = yield* serving(`${outside}/show`);
      const track = yield* idOf('the sound');
      const sound = yield* fetched(`/tracks/${track}/sound.wav`);

      assert.strictEqual(sound, 'the sound');
    });
  });
});
