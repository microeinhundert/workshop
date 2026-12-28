import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { inRealTime, readJson } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Fiber, FileSystem, MutableRef, Option, Path, type PlatformError, Schedule, String } from 'effect';

import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import type { AppUpdate } from '#src/features/app-update/model/app-update.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { freshEditor, keptEditors, NEWER_EDITOR, offerEditor, readyEditor, stateNow, statesOfLook, statesTo, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { BROKEN_SEAL, WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * A still newer editor than the one that is ready.
 */
const NEWEST_EDITOR = VersionNumber.make('1.6.0');

/**
 * What the folder of the record of a change holds, none where no change has begun.
 */
const recordFiles = Effect.fnUntraced(function* ({ folder }: TestEditor) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* absentWhenMissing(fileSystem.readDirectory(path.join(folder, 'hand-over')));
});

/**
 * Asks an editor to leave for the newer one that is ready, after something else has happened, and gives whether it does
 * and what is known of its update then.
 */
const leavesAfter = <Failure, Requirements>(editor: TestEditor, happening: Effect.Effect<unknown, Failure, Requirements>) => {
  return whileRunning(
    editor,
    Effect.fnUntraced(function* (update) {
      yield* statesTo('Ready')(update);
      yield* happening;

      return {
        leaves: yield* update.handOver,
        state: yield* stateNow(update),
      };
    }),
  );
};

/**
 * Has the Mac look at the seal of every app but the one that is ready only once it is let to, so that a still newer one
 * arrives no sooner: gives what tells that one is there, and what lets it.
 */
const heldArrival = Effect.fnUntraced(function* (editor: TestEditor) {
  const arrived = yield* Deferred.make<void>();
  const isLet = yield* Deferred.make<void>();

  MutableRef.set(
    editor.seal,
    AppSeal.of({
      ...WHOLE_SEAL,
      check: (app) => {
        if (String.includes(app, NEWER_EDITOR)) {
          return Effect.void;
        }

        return Effect.andThen(Deferred.succeed(arrived, undefined), Deferred.await(isLet));
      },
    }),
  );

  return {
    arrived,
    isLet,
  };
});

/**
 * Asks an editor to leave for the newer one that is ready.
 */
type Leaving = (editor: TestEditor, update: AppUpdate) => Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path>;

/**
 * Asks an editor to leave, and gives the wait for its answer up as soon as the change is written down.
 */
const givenUp = Effect.fnUntraced(function* (editor: TestEditor, { handOver }: AppUpdate) {
  const asking = yield* Effect.forkChild(handOver);

  yield* recordFiles(editor).pipe(
    Effect.repeat({
      until: Option.exists(Array.contains('awaited.json')),
    }),
    inRealTime('the record of the change'),
  );
  yield* Fiber.interrupt(asking);
});

/**
 * What is known of the update of an editor once a still newer one has arrived just after it was asked to leave.
 */
const stateAfterNewest = Effect.fnUntraced(function* (editor: TestEditor, leave: Leaving) {
  const { arrived, isLet } = yield* heldArrival(editor);

  yield* offerEditor(editor, {
    version: NEWEST_EDITOR,
  });

  return yield* whileRunning(
    editor,
    Effect.fnUntraced(function* (update) {
      yield* Deferred.await(arrived).pipe(inRealTime('the still newer editor'));
      yield* leave(editor, update);
      yield* Deferred.succeed(isLet, undefined);
      yield* keptEditors(editor).pipe(
        Effect.repeat({
          schedule: Schedule.spaced(Duration.millis(20)),
          until: Array.contains<string>(NEWEST_EDITOR),
        }),
        inRealTime('the still newer editor on the disk'),
      );
      yield* Effect.sleep(Duration.millis(300));

      return yield* stateNow(update);
    }),
  );
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('An app that is asked to leave for the newer one that is ready', (it) => {
  it.effect('writes down that the ready one takes its place, and has the app quit', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const editor = yield* readyEditor;
      const bundle = yield* Effect.fromOption(editor.app.bundle);
      const { leaves } = yield* leavesAfter(editor, Effect.void);
      const record = yield* readJson(path.join(editor.folder, 'hand-over'), 'awaited.json');

      assert.isTrue(leaves);
      assert.strictEqual(MutableRef.get(editor.quits), 1);
      deepStrictEqual(record, {
        bundle,
        version: NEWER_EDITOR,
      });
    });
  });

  it.effect('stays where nothing is ready', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const leaves = yield* whileRunning(editor, (update) => {
        return Effect.andThen(statesOfLook(update), update.handOver);
      });

      const record = yield* recordFiles(editor);

      assert.isFalse(leaves);
      assertNone(record);
      assert.strictEqual(MutableRef.get(editor.quits), 0);
    });
  });

  it.effect('looks at the ready one again right before, and takes it back where it is not the one of its list any more', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      const { leaves, state } = yield* leavesAfter(
        editor,
        Effect.sync(() => {
          MutableRef.set(editor.seal, BROKEN_SEAL);
        }),
      );

      const record = yield* recordFiles(editor);

      assert.isFalse(leaves);
      assert.isFalse(Option.exists(state, AppUpdateState.guards.Ready));
      assertNone(record);
    });
  });

  it.effect('looks at its place again right before, and says what is in the way where it cannot be replaced any more', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const editor = yield* readyEditor;
      const bundle = yield* Effect.fromOption(editor.app.bundle);
      const applications = path.dirname(bundle);

      const { leaves, state } = yield* leavesAfter(editor, fileSystem.chmod(applications, 0o555)).pipe(Effect.ensuring(Effect.orDie(fileSystem.chmod(applications, 0o755))));

      const record = yield* recordFiles(editor);

      assert.isFalse(leaves);
      assertSome(
        state,
        AppUpdateState.cases.NotPossible.make({
          fault: 'unwritable',
          move: Option.none(),
        }),
      );
      assertNone(record);
    });
  });

  it.effect.each<{
    readonly leave: Leaving;
    readonly occasion: string;
  }>([
    {
      leave: (_, { handOver }) => {
        return Effect.asVoid(handOver);
      },
      occasion: 'before it has quit',
    },
    {
      leave: givenUp,
      occasion: 'and whoever asked is gone meanwhile',
    },
  ])('quits, and keeps the one it leaves for, also where a still newer one arrives $occasion', ({ leave }) => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;
      const state = yield* stateAfterNewest(editor, leave);
      const kept = yield* keptEditors(editor);

      assert.strictEqual(MutableRef.get(editor.quits), 1);
      assert.include(kept, NEWER_EDITOR);
      assertSome(
        state,
        AppUpdateState.cases.Ready.make({
          version: NEWER_EDITOR,
        }),
      );
    });
  });
});
