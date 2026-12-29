import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Duration, Effect, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { failuresOf, freshEditor, keptEditors, NEWER_EDITOR, offerEditor, readyEditor, spoil, stateKindsOf, stateNow, statesTo, statesToVersion, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { untilNextLook } from '#tests/helpers/update-states.ts';

/**
 * How long an app stays open between two looks for a newer Version of itself.
 */
const INTERVAL = Duration.hours(4);

/**
 * How long it waits after the source could not be reached.
 */
const PAUSE = Duration.minutes(15);

/**
 * How often the disk is asked for its room while a newer Version waits for it.
 */
const POLL = Duration.seconds(10);

layer(INSTALL_PLATFORM)('An app that looks for a newer Version of itself again', (it) => {
  it.effect('does so after hours, and brings a still newer one while one is ready', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;
      const version = VersionNumber.make('1.6.0');

      yield* offerEditor(editor);

      const states = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('Ready')(update);
          yield* untilNextLook(INTERVAL);
          yield* offerEditor(editor, {
            version,
          });
          yield* TestClock.adjust(INTERVAL);

          const seen = yield* statesToVersion(version)(update);

          yield* untilNextLook(INTERVAL);

          return seen;
        }),
      );

      const kept = yield* keptEditors(editor);

      // The one that is ready is told of all the while.
      deepStrictEqual(stateKindsOf(states), ['Ready']);
      deepStrictEqual(kept, ['1.6.0']);
    });
  });

  it.effect('stays with the one that is ready where the still newer one arrives damaged', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      yield* offerEditor(editor, {
        version: VersionNumber.make('1.6.0'),
      });
      spoil(editor);

      const state = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* untilNextLook(INTERVAL);

          return yield* stateNow(update);
        }),
      );

      const kept = yield* keptEditors(editor);

      assertSome(
        state,
        AppUpdateState.cases.Ready.make({
          version: NEWER_EDITOR,
        }),
      );
      deepStrictEqual(kept, ['1.5.0']);
      deepStrictEqual(failuresOf(editor), ['ArchiveDamaged']);
    });
  });

  it.effect('does so after minutes where the source could not be reached, which no state tells of', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const states = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* untilNextLook(PAUSE);
          const resting = yield* stateNow(update);

          yield* offerEditor(editor);
          yield* TestClock.adjust(PAUSE);
          const later = yield* statesTo('Ready')(update);

          return {
            later,
            resting,
          };
        }),
      );

      assertSome(states.resting, AppUpdateState.cases.Idle.make({}));
      deepStrictEqual(stateKindsOf(states.later).slice(-1), ['Ready']);
      deepStrictEqual(failuresOf(editor), ['SourceUnreachable']);
    });
  });

  it.effect('waits for room on the disk, says how much is missing, and goes on once there is enough', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      MutableRef.set(editor.free, 0);

      const seen = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          const states = yield* statesTo('WaitingForRoom')(update);
          const { missing, version } = yield* Effect.fromOption(Array.findFirst(states, AppUpdateState.guards.WaitingForRoom));

          yield* untilNextLook(POLL);
          MutableRef.set(editor.free, missing - 1);
          yield* TestClock.adjust(POLL);
          yield* untilNextLook(POLL);
          const nearly = yield* stateNow(update);

          MutableRef.set(editor.free, missing);
          yield* TestClock.adjust(POLL);

          return {
            later: yield* statesTo('Ready')(update),
            nearly,
            version,
          };
        }),
      );

      assert.strictEqual(seen.version, NEWER_EDITOR);
      assertSome(
        seen.nearly,
        AppUpdateState.cases.WaitingForRoom.make({
          missing: 1,
          version: NEWER_EDITOR,
        }),
      );
      deepStrictEqual(stateKindsOf(seen.later).slice(-1), ['Ready']);
      deepStrictEqual(failuresOf(editor), ['DiskFull']);
    });
  });
});
