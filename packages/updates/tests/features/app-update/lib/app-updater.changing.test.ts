import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, MutableRef, Option, Path } from 'effect';

import type { AppOpening, SetAsideVersion } from '#src/features/app-update/model/app-start.ts';
import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import { type HandOverStage, recordName } from '#src/features/app-update/model/hand-over-stage.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { failuresOf, freshEditor, keptEditors, NEWER_EDITOR, offerEditor, RUNNING, stateKindsOf, stateNow, statesOfLook, statesTo, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';

/**
 * What the start of the newer editor gives, which has yet to confirm.
 */
const ON_TRIAL: AppOpening = {
  failure: Option.none(),
  hasToConfirm: true,
  setAside: Option.none(),
};

/**
 * What a start gives that could not look after the update.
 */
const unsure = (): AppOpening => {
  return {
    failure: Option.some(
      LibraryUnusable.make({
        cause: undefined,
      }),
    ),
    hasToConfirm: false,
    setAside: Option.none(),
  };
};

/**
 * An editor older than the one that runs, which waits aside.
 */
const OLD = VersionNumber.make('1.3.0');

/**
 * Leaves the record of a change at a stage, with the old editor aside and what is left of the folder the new one came
 * from. That one is the editor that runs, where no other is named.
 */
const leaveChange = Effect.fnUntraced(function* (editor: TestEditor, stage: HandOverStage, version: VersionNumber = RUNNING) {
  const bundle = yield* Effect.fromOption(editor.app.bundle);

  yield* writeFiles(editor.folder, {
    [`hand-over/${recordName(stage)}`]: {
      bundle,
      version,
    },
    [`versions/${version}/version.json`]: {},
    'aside/Editor.app/Contents/build': OLD,
  });
});

/**
 * What a folder holds, none where it is not there.
 */
const heldBy = Effect.fnUntraced(function* (editor: TestEditor, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* absentWhenMissing(fileSystem.readDirectory(path.join(editor.folder, name)));
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Changing the app that runs over to a newer one', (it) => {
  it.effect('removes the old app once the new one confirms, and has it go on however often it does', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, ON_TRIAL);
      yield* leaveChange(editor, 'trial');

      const answers = yield* whileRunning(editor, ({ confirm }) => {
        return Effect.all([confirm, confirm, confirm], {
          concurrency: 'unbounded',
        });
      });

      const aside = yield* heldBy(editor, 'aside');
      const record = yield* heldBy(editor, 'hand-over');

      deepStrictEqual(answers, [true, true, true]);
      assert.strictEqual(MutableRef.get(editor.quits), 0);
      assertNone(aside);
      assertNone(record);
      deepStrictEqual(failuresOf(editor), []);
    });
  });

  it.effect('has the new app quit where it confirms after the old one was asked back, and removes nothing', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, ON_TRIAL);
      yield* leaveChange(editor, 'returning');

      const goesOn = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      const aside = yield* heldBy(editor, 'aside');
      const record = yield* heldBy(editor, 'hand-over');

      assert.isFalse(goesOn);
      assert.strictEqual(MutableRef.get(editor.quits), 1);
      assertSome(aside, ['Editor.app']);
      assertSome(record, ['returning.json']);
    });
  });

  it.effect('has an app go on that has nothing to confirm, also where it has no source', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const withSource = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      MutableRef.set(editor.source, Option.none());

      const without = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      assert.isTrue(withSource);
      assert.isTrue(without);
    });
  });

  it.effect('has a new app confirm also where it was built without a source', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, ON_TRIAL);
      MutableRef.set(editor.source, Option.none());
      yield* leaveChange(editor, 'trial');

      const goesOn = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      const record = yield* heldBy(editor, 'hand-over');

      assert.isTrue(goesOn);
      assertNone(record);
    });
  });

  it.effect('leaves everything as the old app has left it until the new one has confirmed, and looks for a newer one from then on', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, ON_TRIAL);
      yield* leaveChange(editor, 'trial');
      yield* offerEditor(editor);

      const before = yield* whileRunning(editor, (update) => {
        return Effect.gen(function* () {
          yield* Effect.sleep(Duration.millis(300));

          const known = yield* stateNow(update);
          const kept = yield* keptEditors(editor);
          const asked = MutableRef.get(editor.server.asked);

          yield* update.confirm;
          yield* statesTo('Ready')(update);

          return {
            asked,
            kept,
            known,
          };
        });
      });

      const kept = yield* keptEditors(editor);

      assertSome(before.known, AppUpdateState.cases.Idle.make({}));
      deepStrictEqual(before.kept, [RUNNING]);
      deepStrictEqual(before.asked, []);
      deepStrictEqual(kept, [NEWER_EDITOR]);
    });
  });

  it.effect('tells of a Version that was set aside until a newer one is ready', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const setAside: SetAsideVersion = {
        inUse: RUNNING,
        reason: 'unmoved',
        version: NEWER_EDITOR,
      };

      MutableRef.set(editor.opening, {
        failure: Option.none(),
        hasToConfirm: false,
        setAside: Option.some(setAside),
      });
      yield* offerEditor(editor, {
        version: VersionNumber.make('1.6.0'),
      });

      const states = yield* whileRunning(editor, statesTo('Ready'));

      assertSome(Array.head(states), AppUpdateState.cases.SetAside.make(setAside));
      deepStrictEqual(Array.difference(stateKindsOf(states), ['Downloading', 'Unpacking']), ['SetAside', 'Ready']);
    });
  });

  it.effect('never fetches a refused Version again', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* writeFiles(editor.folder, {
        'history.json': {
          damaged: [],
          refused: [NEWER_EDITOR],
          tried: [],
          working: [],
        },
      });
      yield* offerEditor(editor);
      const states = yield* whileRunning(editor, statesOfLook);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Idle']);
      deepStrictEqual(MutableRef.get(editor.server.asked), []);
    });
  });

  it.effect('tells the app what kept its start from looking after the update', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, unsure());
      yield* whileRunning(editor, (update) => {
        return Effect.andThen(update.confirm, statesOfLook(update));
      });

      assertSome(Array.head(failuresOf(editor)), 'LibraryUnusable');
    });
  });

  it.effect('has a new app confirm also where its start could not find out that it has to', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, unsure());
      yield* leaveChange(editor, 'trial');

      const goesOn = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      const aside = yield* heldBy(editor, 'aside');
      const record = yield* heldBy(editor, 'hand-over');

      assert.isTrue(goesOn);
      assertNone(aside);
      assertNone(record);
    });
  });

  it.effect('does not confirm another app where its start could not find out which one has to', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.opening, unsure());
      yield* leaveChange(editor, 'trial', NEWER_EDITOR);

      const goesOn = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      const record = yield* heldBy(editor, 'hand-over');

      assert.isTrue(goesOn);
      assertSome(record, ['trial.json']);
    });
  });

  it.effect('has a new app go on where the disk does not let it confirm, and tells it why', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* writeFiles(editor.folder, {
        'hand-over': 'a file where the folder of the record belongs',
      });
      MutableRef.set(editor.opening, ON_TRIAL);

      const goesOn = yield* whileRunning(editor, ({ confirm }) => {
        return confirm;
      });

      assert.isTrue(goesOn);
      deepStrictEqual(failuresOf(editor), ['LibraryUnusable']);
    });
  });
});
