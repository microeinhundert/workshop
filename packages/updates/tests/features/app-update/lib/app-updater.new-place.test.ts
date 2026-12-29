import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';

import { type ApplicationsPlace, AppUpdateState, type PlaceFault } from '#src/features/app-update/model/app-update-state.ts';
import { statesTo, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { locked, type MisplacedEditor, misplacedEditor, openedFrom } from '#tests/helpers/misplaced-editors.ts';

/**
 * What an editor says of where it is, once it has looked: that it cannot be replaced there, and where it would move to.
 */
const foundOf = Effect.fnUntraced(function* (editor: MisplacedEditor) {
  const states = yield* whileRunning(editor, statesTo('NotPossible'));

  return Array.last(states);
});

/**
 * An editor that cannot be replaced where it is for this reason, and could move to this place or to none.
 */
const notPossible = (fault: PlaceFault, to: Option.Option<ApplicationsPlace>) => {
  return Option.some(
    AppUpdateState.cases.NotPossible.make({
      fault,
      move: Option.map(to, (place) => {
        return {
          isUnderWay: false,
          to: place,
        };
      }),
    }),
  );
};

/**
 * The files of the Mac, on which everything under these folders lies on another volume.
 */
const onOtherVolume = (fileSystem: FileSystem.FileSystem, folders: readonly string[]) => {
  return overridingFileSystem(fileSystem, {
    stat: (path) => {
      return Effect.map(fileSystem.stat(path), (info) => {
        const isOther = Array.some(folders, (folder) => {
          return String.startsWith(path, folder);
        });

        return {
          ...info,
          dev: isOther ? info.dev + 1n : info.dev,
        };
      });
    },
  });
};

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Where an app that cannot be replaced would move to', (it) => {
  it.effect('is the folder of apps that everyone on the Mac shares', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      const found = yield* foundOf(editor);

      deepStrictEqual(found, notPossible('translocated', Option.some('shared')));
    });
  });

  it.effect('is the folder of apps in the home folder where the account may not change the shared one', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      yield* locked(editor.places.shared);
      const found = yield* foundOf(editor);

      deepStrictEqual(found, notPossible('translocated', Option.some('home')));
    });
  });

  it.effect('is none where the account may change neither', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* misplacedEditor;

      yield* fileSystem.makeDirectory(editor.places.home);
      yield* locked(editor.places.shared);
      yield* locked(editor.places.home);
      const found = yield* foundOf(editor);

      deepStrictEqual(found, notPossible('translocated', Option.none()));
    });
  });

  it.effect.each<{
    readonly others: (editor: MisplacedEditor) => readonly string[];
    readonly to: Option.Option<ApplicationsPlace>;
    readonly which: string;
  }>([
    {
      others: ({ places }) => {
        return [places.shared];
      },
      to: Option.some('home'),
      which: 'the shared folder is',
    },
    {
      others: ({ home, places }) => {
        return [places.shared, home];
      },
      to: Option.none(),
      which: 'both folders are',
    },
  ])('leaves out a folder on another volume than the newer Versions, where $which', ({ others, to }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* misplacedEditor;

      const found = yield* Effect.provideService(foundOf(editor), FileSystem.FileSystem, onOtherVolume(fileSystem, others(editor)));

      deepStrictEqual(found, notPossible('translocated', to));
    });
  });

  it.effect('is there for any reason, such as an app the account may not change', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const editor = yield* misplacedEditor;
      const elsewhere = path.join(editor.home, 'Editor.app');

      yield* fileSystem.makeDirectory(elsewhere);
      yield* locked(elsewhere);
      const found = yield* foundOf(openedFrom(editor, elsewhere));

      deepStrictEqual(found, notPossible('unwritable', Option.some('shared')));
    });
  });

  it.effect.each<{
    readonly place: ApplicationsPlace;
  }>([
    {
      place: 'home',
    },
    {
      place: 'shared',
    },
  ])('is none for an app that lies in the $place folder already', ({ place }) => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;
      const fileSystem = yield* FileSystem.FileSystem;
      const bundle = editor.moved[place];

      yield* fileSystem.makeDirectory(bundle, {
        recursive: true,
      });
      yield* locked(bundle);
      const found = yield* foundOf(openedFrom(editor, bundle));

      deepStrictEqual(found, notPossible('unwritable', Option.none()));
    });
  });

  it.effect('is none for an app that names no folders to move to', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      const found = yield* foundOf({
        ...editor,
        applications: Option.none(),
      });

      deepStrictEqual(found, notPossible('translocated', Option.none()));
    });
  });
});
