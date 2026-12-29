import { type FileTree, inRealTime, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, FileSystem, MutableRef, Option, Order, Path } from 'effect';

import type { ApplicationsFolders } from '#src/features/app-update/model/app-update-settings.ts';
import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { freshEditor, stateNow, statesTo, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * The folder macOS opens an app from that nobody has moved, as a stand-in for it in a folder of the test's own.
 */
const TRANSLOCATED = 'AppTranslocation/5B0F2D3C/d';

/**
 * What the Mac of a misplaced editor holds: the editor, another app and the home folder of the person.
 */
const MISPLACED_FILES: FileTree = {
  [`${TRANSLOCATED}/${EDITOR.bundle}/Contents/build`]: '1.4.0\n',
  [`${TRANSLOCATED}/${EDITOR.executable}`]: '#!/bin/sh\n',
  'Applications/Other.app/Contents/build': 'another app\n',
  'home/notes.txt': 'something else\n',
};

/**
 * An editor that was opened where it cannot be replaced, and the folders it may move to.
 */
export interface MisplacedEditor extends TestEditor {
  /**
   * The home folder of the person, in which the `home` one of the folders is to be.
   */
  readonly home: string;
  /**
   * The editor in each of the folders, where nothing lies yet.
   */
  readonly moved: ApplicationsFolders;
  /**
   * The path it was opened from.
   */
  readonly opened: string;
  readonly places: ApplicationsFolders;
}

/**
 * An editor macOS opened from a place of its own, on a Mac whose shared folder of
 * apps holds another app, and whose person has no folder of apps of their own yet.
 */
export const misplacedEditor = Effect.gen(function* () {
  const path = yield* Path.Path;
  const editor = yield* freshEditor;
  const root = yield* temporaryDirectory(MISPLACED_FILES);

  const opened = path.join(root, TRANSLOCATED, EDITOR.bundle);
  const home = path.join(root, 'home');

  const places: ApplicationsFolders = {
    home: path.join(home, 'Applications'),
    shared: path.join(root, 'Applications'),
  };

  const misplaced: MisplacedEditor = {
    ...editor,
    app: {
      ...editor.app,
      bundle: Option.some(opened),
    },
    applications: Option.some(places),
    home,
    moved: {
      home: path.join(places.home, EDITOR.bundle),
      shared: path.join(places.shared, EDITOR.bundle),
    },
    opened,
    places,
  };

  return misplaced;
});

/**
 * The editor as if it had been opened from another path.
 */
export const openedFrom = (editor: MisplacedEditor, bundle: string): MisplacedEditor => {
  return {
    ...editor,
    app: {
      ...editor.app,
      bundle: Option.some(bundle),
    },
  };
};

/**
 * Has a folder take no changes for the scope.
 */
export const locked = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* Effect.acquireRelease(fileSystem.chmod(folder, 0o555), () => {
    return Effect.orDie(fileSystem.chmod(folder, 0o755));
  });
});

/**
 * Has the Mac of an editor look at the seal of the copy only once it
 * is let to: gives what tells that it was asked, and what lets it.
 */
export const heldCopy = Effect.fnUntraced(function* ({ seal }: MisplacedEditor) {
  const asked = yield* Deferred.make<void>();
  const isLet = yield* Deferred.make<void>();

  MutableRef.set(
    seal,
    AppSeal.of({
      ...WHOLE_SEAL,
      check: () => {
        return Effect.andThen(Deferred.succeed(asked, undefined), Deferred.await(isLet));
      },
    }),
  );

  return {
    asked: Deferred.await(asked).pipe(inRealTime('the look at the copy')),
    letGo: Deferred.succeed(isLet, undefined),
  };
});

/**
 * An editor that can move to the shared folder, and whether it does so now.
 */
export const movable = (isUnderWay: boolean) => {
  return AppUpdateState.cases.NotPossible.make({
    fault: 'translocated',
    move: Option.some({
      isUnderWay,
      to: 'shared',
    }),
  });
};

/**
 * Has an editor move once it has said that it can, after what a test does right
 * before, and gives what became of that and what the editor says of itself then.
 */
export const movedOf = <Failure = never, Requirements = never>(editor: MisplacedEditor, before: Effect.Effect<void, Failure, Requirements> = Effect.void) => {
  return whileRunning(
    editor,
    Effect.fnUntraced(function* (update) {
      yield* statesTo('NotPossible')(update);
      yield* before;

      return {
        answer: yield* update.move,
        state: yield* stateNow(update),
      };
    }),
  );
};

/**
 * What lies in the folder of the newer Versions and in the shared folder of apps.
 */
export const leftBy = Effect.fnUntraced(function* ({ folder, places }: MisplacedEditor) {
  const fileSystem = yield* FileSystem.FileSystem;
  const applications = yield* fileSystem.readDirectory(places.shared);

  return {
    applications: Array.sort(applications, Order.String),
    folder: yield* fileSystem.readDirectory(folder),
  };
});

/**
 * What is left of a move that came to nothing.
 */
export const NOTHING_MOVED = {
  applications: ['Other.app'],
  folder: [],
};
