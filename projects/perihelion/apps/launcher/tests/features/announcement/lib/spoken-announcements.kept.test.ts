import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { overridingFileSystem, printedBy } from '@microeinhundert/test-kit';
import { Array, ByteSize, Effect, Fiber, FileSystem, Layer, Option, Path, PlatformError, String } from 'effect';

import { announceAll, announced, announcing, artist, heard, heardStates, launcherFolder, soundsOf } from '#tests/helpers/announcement-runs.ts';

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('the kept announcements', (it) => {
  it.effect('speaks a name once, and finds it again after a new start', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const first = yield* announcing(folder, announceAll(['Daft Punk', 'Daft Punk']));
      const second = yield* announcing(folder, announceAll(['Daft Punk', 'Justice']));

      assert.deepStrictEqual(first.spoken, ['Please welcome... Daft Punk!']);
      assert.deepStrictEqual(second.spoken, ['Please welcome... Justice!']);
      assert.deepStrictEqual(first.value[0], second.value[0]);
    });
  });

  it.effect('speaks a name anew that is said another way', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const written = yield* announced(artist('Kaskade'));

          yield* heard(written, 'welcome');

          const said = yield* announced(
            Option.some({
              name: 'Kaskade',
              sayAs: Option.some('Cascade'),
            }),
          );

          yield* heard(said, 'welcome');

          return [written, said];
        }),
      );

      assert.deepStrictEqual(spoken, ['Please welcome... Kaskade!', 'Please welcome... Cascade!']);
      assert.notStrictEqual(value[0], value[1]);
    });
  });

  it.effect('makes an announcement again that was lost, whole or in part', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* launcherFolder;
      const { value } = yield* announcing(folder, announceAll(['Daft Punk', 'Justice']));
      const [lost, broken] = value;

      yield* fileSystem.remove(path.join(folder, 'announcements', `${lost}`), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, 'announcements', `${broken}`, 'welcome.wav'), '');

      const { spoken } = yield* announcing(folder, announceAll(['Daft Punk', 'Justice']));

      assert.lengthOf(spoken, 2);
    });
  });

  it.effect('makes an announcement again that goes as it is found', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* launcherFolder;

      yield* announcing(folder, announceAll(['Daft Punk']));

      // As where another one takes its room at that very moment.
      const vanishing = FileSystem.FileSystem.of({
        ...fileSystem,
        utimes: Effect.fnUntraced(function* (kept, accessed, modified) {
          yield* fileSystem.remove(kept, {
            recursive: true,
          });
          yield* fileSystem.utimes(kept, accessed, modified);
        }),
      });

      const { spoken } = yield* Effect.provideService(announcing(folder, announceAll(['Daft Punk'])), FileSystem.FileSystem, vanishing);

      assert.lengthOf(spoken, 1);
    });
  });

  it.effect('keeps the announcements within their room, those that were asked for last, and touches nothing else', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* launcherFolder;
      const kept = path.join(folder, 'announcements');

      yield* fileSystem.makeDirectory(kept);
      yield* fileSystem.writeFileString(path.join(kept, 'notes.txt'), 'mine');

      // Three of them fit into the room, and the first is asked for again before the fourth comes. The room is taken by
      // the greeting: a welcome of that size would be far too long to be served.
      const { value } = yield* announcing(folder, announceAll(['One', 'Two', 'Three', 'One', 'Four']), (words) => {
        return Effect.succeed({
          ...soundsOf(words),
          greeting: soundsOf(words, ByteSize.toNumberUnsafe(ByteSize.mebibytes(10))).greeting,
        });
      });

      const [one, , three, , four] = value;
      const left = yield* fileSystem.readDirectory(kept);

      assert.sameMembers(Array.fromIterable(left), ['notes.txt', `${one}`, `${three}`, `${four}`]);
    });
  });

  it.effect('says in the log where the disk refuses an announcement', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* launcherFolder;

      yield* fileSystem.writeFileString(path.join(folder, 'announcements'), 'a file where the folder should be');

      const { logText } = yield* printedBy(announcing(folder, announceAll(['Daft Punk'])));

      assert.include(logText, 'the disk refused it');
    });
  });

  it.effect('says once why the voice is silent where the disk does not say what is kept', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* launcherFolder;

      const unreadable = overridingFileSystem(fileSystem, {
        stat: (path) => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'stat',
              module: 'FileSystem',
              pathOrDescriptor: path,
            }),
          );
        },
      });

      const { logText, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const told = yield* heardStates(3);

          yield* announced(artist('Daft Punk'));

          return yield* Fiber.join(told);
        }),
      ).pipe(printedBy, Effect.provideService(FileSystem.FileSystem, unreadable));

      assert.deepStrictEqual(value.value, ['ready', 'preparing', 'silent']);
      assert.lengthOf(String.split(logText, 'announcement_failed'), 2);
      assert.notInclude(logText, 'Daft Punk');
    });
  });
});
