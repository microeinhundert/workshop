import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { Duration, Effect, Layer, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { failuresOf, keptEditors, NEWER_EDITOR, offerEditor, readyEditor, stateKindsOf, stateNow, statesTo, statesToVersion, takeEditorsBack, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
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

// A test console per case, so each reads only what its own app logged.
layer(Layer.merge(INSTALL_PLATFORM, structuredLogs), {
  buildPerTest: true,
})('An app whose ready newer Version is taken back from the list', (it) => {
  it.effect('lets it go at the look that finds so, while it is open, and says so in the log', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      const { logLines, value: states } = yield* printedBy(
        whileRunning(
          editor,
          Effect.fnUntraced(function* (update) {
            yield* statesTo('Ready')(update);
            yield* untilNextLook(INTERVAL);
            yield* takeEditorsBack(editor);
            yield* TestClock.adjust(INTERVAL);

            return yield* statesTo('Idle')(update);
          }),
        ),
      );

      const kept = yield* keptEditors(editor);

      deepStrictEqual(stateKindsOf(states).slice(-1), ['Idle']);
      deepStrictEqual(kept, []);
      deepStrictEqual(failuresOf(editor), []);
      deepStrictEqual(logLines, [
        {
          annotations: {
            version: NEWER_EDITOR,
          },
          message: 'kept_version_taken_back',
        },
      ]);
    });
  });

  it.effect.each([
    {
      listOtherwise: takeEditorsBack,
      what: 'names none any more',
    },
    {
      listOtherwise: (editor: TestEditor) => {
        return offerEditor(editor, {
          minimumSystem: '14.0',
        });
      },
      what: 'has another archive under its number',
    },
  ])('keeps it where it is about to take the place of the app, though the list $what, and fetches nothing', ({ listOtherwise }) => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      const { logLines, value: leaves } = yield* printedBy(
        whileRunning(
          editor,
          Effect.fnUntraced(function* (update) {
            yield* statesTo('Ready')(update);
            yield* untilNextLook(INTERVAL);
            const isLeaving = yield* update.handOver;

            yield* listOtherwise(editor);
            yield* TestClock.adjust(INTERVAL);
            yield* untilNextLook(INTERVAL);

            return isLeaving;
          }),
        ),
      );

      const kept = yield* keptEditors(editor);

      assert.isTrue(leaves);
      deepStrictEqual(kept, [NEWER_EDITOR]);
      deepStrictEqual(MutableRef.get(editor.server.asked), []);
      deepStrictEqual(logLines, []);
    });
  });

  it.effect('fetches the one the list still has, though it is older than the one that was ready', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;
      const version = VersionNumber.make('1.4.5');

      yield* takeEditorsBack(editor);
      yield* offerEditor(editor, {
        version,
      });
      yield* whileRunning(editor, statesToVersion(version));
      const kept = yield* keptEditors(editor);

      deepStrictEqual(kept, ['1.4.5']);
    });
  });

  it.effect('fetches it anew where the list has another archive under its number', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      yield* offerEditor(editor, {
        minimumSystem: '14.0',
      });

      const states = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('Downloading')(update);

          return yield* statesTo('Ready')(update);
        }),
      );

      deepStrictEqual(stateKindsOf(states).slice(-1), ['Ready']);
      deepStrictEqual(MutableRef.get(editor.server.asked).length, 1);
    });
  });

  it.effect('keeps it ready where the source does not answer', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      MutableRef.set(editor.server.files, {});

      const state = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* untilNextLook(PAUSE);

          return yield* stateNow(update);
        }),
      );

      assertSome(
        state,
        AppUpdateState.cases.Ready.make({
          version: NEWER_EDITOR,
        }),
      );
      deepStrictEqual(failuresOf(editor), ['SourceUnreachable']);
    });
  });
});
