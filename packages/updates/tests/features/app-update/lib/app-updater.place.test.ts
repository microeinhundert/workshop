import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, MutableRef, Option, PlatformError, type Predicate, String } from 'effect';
import { TestClock } from 'effect/testing';

import { AppUpdateState, type PlaceFault } from '#src/features/app-update/model/app-update-state.ts';
import { freshEditor, keptEditors, offerEditor, readyEditor, stateNow, statesTo, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { untilNextLook } from '#tests/helpers/update-states.ts';

/**
 * How long an app stays open between two looks at where it is.
 */
const INTERVAL = Duration.hours(4);

/**
 * How Effect tells that the system refuses to have something written, with the code Node has for it.
 */
interface Refusal {
  readonly code: string;
  readonly reason: PlatformError.SystemErrorTag;
}

/**
 * A volume that takes no changes, as a disk image answered on a Mac.
 */
const READ_ONLY: Refusal = {
  code: 'EROFS',
  reason: 'Unknown',
};

/**
 * A folder the account may not change.
 */
const NOT_ALLOWED: Refusal = {
  code: 'EACCES',
  reason: 'PermissionDenied',
};

/**
 * The Mac's file system, on which some paths take no changes.
 */
const refusing = (fileSystem: FileSystem.FileSystem, { code, reason }: Refusal, isRefused: Predicate.Predicate<string>) => {
  return overridingFileSystem(fileSystem, {
    access: (path, options) => {
      if (options?.writable === true && isRefused(path)) {
        return Effect.fail(
          PlatformError.systemError({
            _tag: reason,
            cause: {
              code,
            },
            method: 'access',
            module: 'FileSystem',
          }),
        );
      }

      return fileSystem.access(path, options);
    },
  });
};

/**
 * Whether a path is that of the editor itself, and not that of the folder it is in.
 */
const isBundle = String.endsWith('.app');

/**
 * Whether a path is that of the folder an editor is in.
 */
const isParentOf = ({ app }: TestEditor) => {
  return (path: string) => {
    return Option.exists(app.bundle, String.startsWith(`${path}/`));
  };
};

/**
 * What an editor says once it has looked at where it is, on this file system.
 */
const foundOn = Effect.fnUntraced(function* (editor: TestEditor, fileSystem: FileSystem.FileSystem) {
  const states = yield* whileRunning(editor, statesTo('NotPossible')).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));

  // Nothing was asked for: neither the list nor an archive.
  assert.strictEqual(MutableRef.get(editor.server.listings), 0);
  deepStrictEqual(MutableRef.get(editor.server.asked), []);

  return Array.last(states);
});

/**
 * An editor that cannot be replaced, for this reason, and names no folders it could move to.
 */
const notPossible = (fault: PlaceFault) => {
  return AppUpdateState.cases.NotPossible.make({
    fault,
    move: Option.none(),
  });
};

layer(INSTALL_PLATFORM)('Where an app that runs can be replaced', (it) => {
  it.effect('is not where macOS opened it from a random place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;

      const translocated = {
        ...editor,
        app: {
          ...editor.app,
          bundle: Option.some('/private/var/folders/x1/T/AppTranslocation/5B0F2D3C/d/Editor.app'),
        },
      };

      yield* offerEditor(editor);
      const found = yield* foundOn(translocated, fileSystem);

      assertSome(found, notPossible('translocated'));
    });
  });

  it.effect('is not on a volume that takes no changes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      const found = yield* foundOn(editor, refusing(fileSystem, READ_ONLY, isParentOf(editor)));

      assertSome(found, notPossible('read-only'));
    });
  });

  it.effect('is not in a folder the account may not change', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      const found = yield* foundOn(editor, refusing(fileSystem, NOT_ALLOWED, isParentOf(editor)));

      assertSome(found, notPossible('unwritable'));
    });
  });

  it.effect('is not where the account may not change the app, though it may the folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      const found = yield* foundOn(editor, refusing(fileSystem, NOT_ALLOWED, isBundle));

      assertSome(found, notPossible('unwritable'));
    });
  });

  it.effect('is not on another volume than the folder of the newer Versions', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;

      const twoVolumes = overridingFileSystem(fileSystem, {
        stat: (path) => {
          return Effect.map(fileSystem.stat(path), (info) => {
            return {
              ...info,
              dev: isBundle(path) ? info.dev + 1n : info.dev,
            };
          });
        },
      });

      yield* offerEditor(editor);
      const found = yield* foundOn(editor, twoVolumes);

      assertSome(found, notPossible('other-volume'));
    });
  });

  it.effect('is looked at again, so an app that can be replaced by then gets its update', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;
      const isLocked = MutableRef.make(true);

      const unlockable = refusing(fileSystem, NOT_ALLOWED, () => {
        return MutableRef.get(isLocked);
      });

      yield* offerEditor(editor);

      const states = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* untilNextLook(INTERVAL);
          MutableRef.set(isLocked, false);
          yield* TestClock.adjust(INTERVAL);

          return yield* statesTo('Ready')(update);
        }),
      ).pipe(Effect.provideService(FileSystem.FileSystem, unlockable));

      deepStrictEqual(Option.map(Array.last(states), AppUpdateState.guards.Ready), Option.some(true));
    });
  });

  it.effect('decides also over a Version that is ready, which stays for when it can take the place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* readyEditor;

      const state = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* untilNextLook(INTERVAL);

          return yield* stateNow(update);
        }),
      ).pipe(Effect.provideService(FileSystem.FileSystem, refusing(fileSystem, NOT_ALLOWED, isBundle)));

      const kept = yield* keptEditors(editor);

      assertSome(state, notPossible('unwritable'));
      deepStrictEqual(kept, ['1.5.0']);
    });
  });
});
