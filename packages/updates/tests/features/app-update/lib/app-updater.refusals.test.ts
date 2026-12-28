import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { firstOf } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, MutableRef, Option, Path } from 'effect';

import { failureReason } from '#src/features/install/model/failure-reason.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import type { AppFacts } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { SealUnchecked } from '#src/shared/model/seal-failures.ts';
import { failuresOf, freshEditor, keptEditors, offerEditor, readyEditor, spoil, stateKindsOf, statesOfLook, statesTo, type TestEditor, whileRunning } from '#tests/helpers/editor-updates.ts';
import { VIEWER } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { versionOffer } from '#tests/helpers/offering-source.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { BROKEN_SEAL, WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * The code hash of another app than the one a list names.
 */
const OTHER_HASH = 'ffffffffffffffffffffffffffffffffffffffff';

/**
 * Why each update of an editor failed, in words.
 */
const reasonsOf = ({ failures }: TestEditor) => {
  return Array.map(MutableRef.get(failures), failureReason);
};

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('A newer app that is refused', (it) => {
  it.effect.each<{
    readonly failure: string;
    readonly reason: string;
    readonly seal: AppSeal['Service'];
    readonly stated: Partial<AppFacts>;
    readonly what: string;
  }>([
    {
      failure: 'ArchiveDamaged',
      reason: 'The seal of Editor.app does not hold: a sealed resource is missing or invalid',
      seal: BROKEN_SEAL,
      stated: {},
      what: 'whose seal does not hold',
    },
    {
      failure: 'ArchiveDamaged',
      reason: `The code hash of Editor.app is ${OTHER_HASH}, which is not the one of the list.`,
      seal: AppSeal.of({
        ...WHOLE_SEAL,
        codeHashOf: Function.constant(Effect.succeed(OTHER_HASH)),
      }),
      stated: {},
      what: 'whose code hash is not the one the list names',
    },
    {
      failure: 'ArchiveDamaged',
      reason: 'Editor.app is not the app of the list: its identifier is invalid.example.other where the list says invalid.example.editor; its version is not named where the list says 1.5.0',
      seal: WHOLE_SEAL,
      stated: {
        identifier: Option.some('invalid.example.other'),
        version: Option.none(),
      },
      what: 'that says something else of itself than its list',
    },
    {
      failure: 'LibraryUnusable',
      reason: 'SealUnchecked',
      seal: AppSeal.of({
        ...WHOLE_SEAL,
        check: () => {
          return Effect.fail(
            SealUnchecked.make({
              message: 'not run',
            }),
          );
        },
      }),
      stated: {},
      what: 'whose seal could not be checked',
    },
  ])('is one $what: nothing of it is kept beside the app, and no state tells of a failure', ({ failure, reason, seal, stated }) => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* offerEditor(editor, {}, stated);
      MutableRef.set(editor.seal, seal);
      const states = yield* whileRunning(editor, statesOfLook);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const isUnpacked = yield* fileSystem.exists(path.join(editor.folder, 'unpacking'));
      const kept = yield* keptEditors(editor);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Idle']);
      deepStrictEqual(kept, []);
      assert.isFalse(isUnpacked);
      deepStrictEqual(failuresOf(editor), [failure]);
      deepStrictEqual(reasonsOf(editor), [reason]);
    });
  });

  it.effect('is one whose archive is not the one the list names, of which nothing stays', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      spoil(editor);
      const states = yield* whileRunning(editor, statesOfLook);
      const path = yield* Path.Path;
      const archives = yield* fileSystem.readDirectory(path.join(editor.folder, 'archives'));
      const kept = yield* keptEditors(editor);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Idle']);
      deepStrictEqual(kept, []);
      deepStrictEqual(archives, []);
      deepStrictEqual(failuresOf(editor), ['ArchiveDamaged']);
    });
  });

  it.effect('is not fetched a third time where it arrived damaged twice', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      MutableRef.set(editor.seal, BROKEN_SEAL);
      yield* whileRunning(editor, statesOfLook);
      yield* whileRunning(editor, statesOfLook);
      const states = yield* whileRunning(editor, statesOfLook);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Idle']);
      assert.strictEqual(MutableRef.get(editor.server.asked).length, 2);
    });
  });

  it.effect('is one of a list that is another product’s, of which nothing is asked', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const viewer = yield* packagedViewer({
        version: '9.0.0',
      });

      yield* versionOffer(VIEWER)(editor, viewer);
      const states = yield* whileRunning(editor, statesOfLook);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Idle']);
      deepStrictEqual(MutableRef.get(editor.server.asked), []);
      deepStrictEqual(failuresOf(editor), ['VersionListUntrusted']);
    });
  });

  it.effect('is one of a list older than one that was accepted, also after a restart', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* offerEditor(editor);
      const before = MutableRef.get(editor.server.files);

      yield* offerEditor(editor, {
        version: VersionNumber.make('1.4.0'),
      });
      yield* whileRunning(editor, statesOfLook);
      MutableRef.set(editor.server.files, before);
      yield* whileRunning(editor, statesOfLook);

      deepStrictEqual(MutableRef.get(editor.server.asked), []);
      deepStrictEqual(reasonsOf(editor), ['The list is older than one that was accepted before.']);
    });
  });

  it.effect('is a ready one that was changed since: it is checked at each opening, removed and fetched anew', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;
      const checks = MutableRef.make(0);

      // Broken at the first look of this opening, whole from then on.
      MutableRef.set(
        editor.seal,
        AppSeal.of({
          ...WHOLE_SEAL,
          check: (app) => {
            if (MutableRef.getAndIncrement(checks) === 0) {
              return BROKEN_SEAL.check(app);
            }

            return WHOLE_SEAL.check(app);
          },
        }),
      );

      const states = yield* whileRunning(editor, statesTo('Ready'));
      const again = yield* firstOf(MutableRef.get(editor.server.asked));

      deepStrictEqual(stateKindsOf(states).slice(-4), ['Checking', 'Downloading', 'Unpacking', 'Ready']);
      deepStrictEqual(again, Option.none());
      deepStrictEqual(failuresOf(editor), []);
    });
  });
});
