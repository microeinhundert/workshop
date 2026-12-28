import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, Fiber, MutableRef } from 'effect';

import { failuresOf, freshEditor, stateKindsOf, stateNow, statesOfLook, statesTo, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { heldCopy, leftBy, locked, misplacedEditor, movable, movedOf, NOTHING_MOVED, openedFrom } from '#tests/helpers/misplaced-editors.ts';
import { heldScripts } from '#tests/helpers/script-spawners.ts';
import { buildAt } from '#tests/helpers/stand-in-apps.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Moving an app to where it can be replaced', (it) => {
  it.effect('puts a copy of it there, has the one that runs quit, and leaves that as it is', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      const { answer, state } = yield* movedOf(editor);

      const copy = yield* buildAt(editor.moved.shared);
      const original = yield* buildAt(editor.opened);
      const left = yield* leftBy(editor);

      assert.strictEqual(answer, 'moved');
      assertSome(state, movable(true));
      assertSome(copy, '1.4.0');
      assertSome(original, '1.4.0');
      deepStrictEqual(left, {
        applications: ['Editor.app', 'Other.app'],
        folder: [],
      });
      deepStrictEqual(failuresOf(editor), []);
      assert.strictEqual(MutableRef.get(editor.quits), 1);
    });
  });

  it.effect('leaves what a newer Version is being unpacked into as it is', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      yield* writeFiles(editor.folder, {
        'unpacking/content/halfway': 'half of a Version\n',
      });
      const { answer } = yield* movedOf(editor);
      const left = yield* leftBy(editor);

      assert.strictEqual(answer, 'moved');
      deepStrictEqual(left.folder, ['unpacking']);
    });
  });

  it.effect('makes the folder in the home folder where that one is used and is not there', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      yield* locked(editor.places.shared);
      const { answer } = yield* movedOf(editor);
      const copy = yield* buildAt(editor.moved.home);

      assert.strictEqual(answer, 'moved');
      assertSome(copy, '1.4.0');
    });
  });

  it.effect('gives an app that looks for newer Versions again', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      yield* movedOf(editor);

      const states = yield* whileRunning(openedFrom(editor, editor.moved.shared), statesOfLook);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Idle']);
    });
  });

  it.effect('says that it goes on, and puts nothing there before the copy is known to be whole', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;
      const { asked, letGo } = yield* heldCopy(editor);

      const { answer, left, state } = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('NotPossible')(update);
          const moving = yield* Effect.forkChild(update.move);

          yield* asked;
          const during = yield* stateNow(update);
          const there = yield* leftBy(editor);

          yield* letGo;

          return {
            answer: yield* Fiber.join(moving),
            left: there,
            state: during,
          };
        }),
      );

      assert.strictEqual(answer, 'moved');
      assertSome(state, movable(true));
      deepStrictEqual(left.applications, NOTHING_MOVED.applications);
    });
  });

  it.effect('leaves nothing behind where whoever asked is gone before the copy is whole', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;
      const { asked } = yield* heldCopy(editor);

      const state = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('NotPossible')(update);
          const moving = yield* Effect.forkChild(update.move);

          yield* asked;
          yield* Fiber.interrupt(moving);

          return yield* stateNow(update);
        }),
      );

      const left = yield* leftBy(editor);

      assertSome(state, movable(false));
      deepStrictEqual(left, NOTHING_MOVED);
    });
  });

  it.effect('has the app quit also where whoever asked is gone once the copy lies there', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;
      const { asked, letGo, withHeldScripts } = yield* heldScripts;

      const state = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('NotPossible')(update);
          const moving = yield* Effect.forkChild(update.move);

          yield* asked;

          const interrupting = yield* Effect.forkChild(Fiber.interrupt(moving), {
            startImmediately: true,
          });

          yield* letGo;
          yield* Fiber.join(interrupting);

          return yield* stateNow(update);
        }),
      ).pipe(withHeldScripts);

      const copy = yield* buildAt(editor.moved.shared);

      assertSome(state, movable(true));
      assertSome(copy, '1.4.0');
      assert.strictEqual(MutableRef.get(editor.quits), 1);
    });
  });

  it.effect.each<{
    readonly args: readonly string[];
    readonly hasMoved: boolean;
    readonly what: string;
  }>([
    {
      args: ['/Applications/Editor.app/Contents/MacOS/Editor', '--moved-here'],
      hasMoved: true,
      what: 'one that a move has opened',
    },
    {
      args: ['/Applications/Editor.app/Contents/MacOS/Editor'],
      hasMoved: false,
      what: 'one that a person has opened',
    },
  ])('knows whether the app has moved to where it lies: $what', ({ args, hasMoved }) => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const known = yield* whileRunning(
        {
          ...editor,
          args,
        },
        (update) => {
          return Effect.succeed(update.hasMoved);
        },
      );

      assert.strictEqual(known, hasMoved);
    });
  });

  it.effect('begins nothing else once the app has moved, whatever it is asked for', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      const { answers, state } = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('NotPossible')(update);

          const given = yield* Effect.all([update.move, update.handOver, update.move], {
            concurrency: 1,
          });

          return {
            answers: given,
            state: yield* stateNow(update),
          };
        }),
      );

      deepStrictEqual(answers, ['moved', true, 'moved']);
      assertSome(state, movable(true));
      deepStrictEqual(failuresOf(editor), []);
    });
  });

  it.effect('moves once where it is asked to twice', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      const answers = yield* whileRunning(
        editor,
        Effect.fnUntraced(function* (update) {
          yield* statesTo('NotPossible')(update);

          return yield* Effect.all([update.move, update.move], {
            concurrency: 'unbounded',
          });
        }),
      );

      deepStrictEqual(answers, ['moved', 'moved']);
      deepStrictEqual(failuresOf(editor), []);
    });
  });
});
