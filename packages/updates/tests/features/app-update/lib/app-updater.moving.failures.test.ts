import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { type FileTree, printedBy, structuredLogs, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Fiber, FileSystem, Layer, MutableRef, Option, Path, Scope } from 'effect';
import { TestConsole } from 'effect/testing';

import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { reasonsOf, whileRunning } from '#tests/helpers/editor-updates.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { heldCopy, leftBy, locked, misplacedEditor, movable, movedOf, NOTHING_MOVED } from '#tests/helpers/misplaced-editors.ts';
import { withoutScripts } from '#tests/helpers/script-spawners.ts';
import { buildAt } from '#tests/helpers/stand-in-apps.ts';
import { BROKEN_SEAL, WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * A machine that finds every app whole, and each at another path another one.
 */
const OTHER_APPS = AppSeal.of({
  ...WHOLE_SEAL,
  codeHashOf: (app) => {
    return Effect.succeed(app);
  },
});

layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  excludeTestServices: true,
})('A move of an app that comes to nothing', (it) => {
  it.effect('changes nothing where something has its name there already', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      yield* writeFiles(editor.moved.shared, {
        'Contents/build': '1.3.0\n',
      });
      const { answer, state } = yield* movedOf(editor);
      const there = yield* buildAt(editor.moved.shared);

      assert.strictEqual(answer, 'taken');
      assertSome(state, movable(false));
      assertSome(there, '1.3.0');
      deepStrictEqual(reasonsOf(editor), []);
      assert.strictEqual(MutableRef.get(editor.quits), 0);
    });
  });

  it.effect.each<{
    readonly build: Option.Option<string>;
    readonly files: FileTree;
    readonly what: string;
  }>([
    {
      build: Option.some('1.3.0'),
      files: {
        'Contents/build': '1.3.0\n',
      },
      what: 'another app',
    },
    {
      build: Option.none(),
      files: {},
      what: 'an empty folder',
    },
  ])('changes nothing where $what has got its name there while it was copied', ({ build, files }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* misplacedEditor;
      const { asked, letGo } = yield* heldCopy(editor);

      const moving = yield* Effect.forkChild(movedOf(editor));

      yield* asked;
      yield* fileSystem.makeDirectory(editor.moved.shared);
      yield* writeFiles(editor.moved.shared, files);
      yield* letGo;
      const { answer, state } = yield* Fiber.join(moving);

      const there = yield* buildAt(editor.moved.shared);
      const { folder } = yield* leftBy(editor);

      assert.strictEqual(answer, 'taken');
      assertSome(state, movable(false));
      deepStrictEqual(there, build);
      deepStrictEqual(folder, []);
      deepStrictEqual(reasonsOf(editor), []);
      assert.strictEqual(MutableRef.get(editor.quits), 0);
    });
  });

  it.effect.each<{
    readonly reason: string;
    readonly seal: AppSeal['Service'];
    readonly what: string;
  }>([
    {
      reason: 'SealBroken',
      seal: BROKEN_SEAL,
      what: 'is not whole',
    },
    {
      reason: 'CopyDiffers',
      seal: OTHER_APPS,
      what: 'is another app than the one that runs',
    },
  ])('fails, says why and leaves nothing behind where the copy $what', ({ reason, seal }) => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      MutableRef.set(editor.seal, seal);
      const { answer, state } = yield* movedOf(editor);
      const left = yield* leftBy(editor);

      assert.strictEqual(answer, 'failed');
      assertSome(state, movable(false));
      deepStrictEqual(left, NOTHING_MOVED);
      deepStrictEqual(reasonsOf(editor), [reason]);
      assert.strictEqual(MutableRef.get(editor.quits), 0);
    });
  });

  it.effect('says that it was the program where that cannot copy the app', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const editor = yield* misplacedEditor;

      yield* fileSystem.chmod(path.join(editor.opened, 'Contents', 'build'), 0o000);
      const { answer } = yield* movedOf(editor);
      const left = yield* leftBy(editor);

      assert.strictEqual(answer, 'failed');
      deepStrictEqual(left, NOTHING_MOVED);
      deepStrictEqual(reasonsOf(editor), ['ProgramRefused']);
    });
  });

  it.effect('takes the copy away again where nothing would open it', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      const { answer } = yield* movedOf(editor).pipe(withoutScripts());
      const left = yield* leftBy(editor);

      assert.strictEqual(answer, 'failed');
      deepStrictEqual(left, NOTHING_MOVED);
      deepStrictEqual(reasonsOf(editor), ['ProcessNotStarted']);
    });
  });

  it.effect('says in the log that a copy stays where it can neither be opened nor taken away', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const scope = yield* Effect.scope;
      const editor = yield* misplacedEditor;
      const locking = locked(editor.places.shared).pipe(Effect.orDie, Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Scope.Scope, scope));

      const {
        logLines,
        value: { answer },
      } = yield* printedBy(movedOf(editor).pipe(withoutScripts(locking)));

      assert.strictEqual(answer, 'failed');
      deepStrictEqual(logLines, [
        {
          annotations: {
            reason: 'PermissionDenied',
          },
          message: 'moved_copy_left',
        },
      ]);
    });
  });

  it.effect('looks at the places again right before, and says so where it can move to none any more', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* misplacedEditor;

      yield* fileSystem.makeDirectory(editor.places.home);
      const { answer, state } = yield* movedOf(editor, Effect.andThen(locked(editor.places.home), locked(editor.places.shared)));

      assert.strictEqual(answer, 'failed');
      assertSome(
        state,
        AppUpdateState.cases.NotPossible.make({
          fault: 'translocated',
          move: Option.none(),
        }),
      );
    });
  });

  it.effect('is all there is for an app that keeps no update of itself', () => {
    return Effect.gen(function* () {
      const editor = yield* misplacedEditor;

      MutableRef.set(editor.source, Option.none());

      const answer = yield* whileRunning(editor, ({ move }) => {
        return move;
      });

      const left = yield* leftBy(editor);

      assert.strictEqual(answer, 'failed');
      deepStrictEqual(left, NOTHING_MOVED);
    });
  });
});
