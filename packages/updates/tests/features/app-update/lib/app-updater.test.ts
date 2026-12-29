import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, MutableRef, Option, Path } from 'effect';

import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { NamedVersion } from '#src/features/version-list/model/product.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { failuresOf, freshEditor, keptEditors, NEWER_EDITOR, offerEditor, readyEditor, stateKindsOf, stateNow, statesOfLook, statesTo, statesToVersion, whileRunning } from '#tests/helpers/editor-updates.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';

/**
 * A newer editor that is ready.
 */
const READY = AppUpdateState.cases.Ready.make({
  version: NEWER_EDITOR,
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Updating the app that runs', (it) => {
  it.effect('fetches a newer Version of itself, says how far it is, and leaves the app as it is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const editor = yield* freshEditor;
      const bundle = yield* Effect.fromOption(editor.app.bundle);

      yield* offerEditor(editor);
      const states = yield* whileRunning(editor, statesTo('Ready'));

      const staged = yield* fileSystem.readFileString(path.join(editor.folder, 'versions', '1.5.0', 'content', EDITOR.executable));
      const running = yield* fileSystem.readFileString(path.join(path.dirname(bundle), EDITOR.executable));
      const left = yield* fileSystem.readDirectory(editor.folder);

      deepStrictEqual(stateKindsOf(states).slice(-4), ['Checking', 'Downloading', 'Unpacking', 'Ready']);
      assertSome(Array.last(states), READY);
      assert.strictEqual(staged, '#!/bin/sh\necho 1.5.0\n');
      assert.strictEqual(running, '#!/bin/sh\n');
      assert.sameMembers(left, ['accepted-list.json', 'versions']);
      deepStrictEqual(failuresOf(editor), []);
    });
  });

  it.effect('leaves a copy that a person made of the ready one where it is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const editor = yield* readyEditor;
      const ready = path.join(editor.folder, 'versions', NEWER_EDITOR);

      yield* fileSystem.copy(ready, `${ready}-copy`);
      yield* whileRunning(editor, statesTo('Ready'));
      const kept = yield* keptEditors(editor);

      assert.sameMembers(kept, [NEWER_EDITOR, `${NEWER_EDITOR}-copy`]);
    });
  });

  it.effect.each<{
    readonly named: Partial<NamedVersion<MacAppVersion>>;
    readonly what: string;
  }>([
    {
      named: {
        version: VersionNumber.make('1.4.0'),
      },
      what: 'the Version that runs',
    },
    {
      named: {
        version: VersionNumber.make('1.3.9'),
      },
      what: 'an older Version',
    },
    {
      named: {
        platform: Platform.make('darwin-x64'),
      },
      what: 'a newer Version for another machine',
    },
    {
      named: {
        minimumSystem: '27.3.2',
      },
      what: 'a newer Version that needs a newer macOS',
    },
  ])('rests where the list has $what', ({ named }) => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      yield* offerEditor(editor, named);
      const states = yield* whileRunning(editor, statesOfLook);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Idle']);
      deepStrictEqual(MutableRef.get(editor.server.asked), []);
      deepStrictEqual(failuresOf(editor), []);
    });
  });

  it.effect('finds the Version it has fetched ready at the next opening, without fetching it again', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;
      const states = yield* whileRunning(editor, statesTo('Ready'));

      assertSome(Array.last(states), READY);
      deepStrictEqual(MutableRef.get(editor.server.asked), []);
    });
  });

  it.effect('finds it ready also where the source cannot be asked', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      MutableRef.set(editor.server.files, {});
      const states = yield* whileRunning(editor, statesTo('Ready'));

      assertSome(Array.last(states), READY);
    });
  });

  it.effect('keeps the newest alone from the next opening on where it was closed right after fetching it', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;
      const version = VersionNumber.make('1.6.0');

      yield* offerEditor(editor, {
        version,
      });
      yield* whileRunning(editor, statesToVersion(version));
      const states = yield* whileRunning(editor, statesTo('Ready'));
      const kept = yield* keptEditors(editor);

      assertSome(
        Array.last(states),
        AppUpdateState.cases.Ready.make({
          version,
        }),
      );
      deepStrictEqual(kept, ['1.6.0']);
    });
  });

  it.effect('removes a Version it has fetched once a Version as new runs', () => {
    return Effect.gen(function* () {
      const editor = yield* readyEditor;

      const updated = {
        ...editor,
        app: {
          ...editor.app,
          version: NEWER_EDITOR,
        },
      };

      const states = yield* whileRunning(updated, statesOfLook);
      const kept = yield* keptEditors(editor);

      deepStrictEqual(stateKindsOf(states), ['Checking', 'Idle']);
      deepStrictEqual(kept, []);
    });
  });

  it.effect('says that it does not update where it was built without a source', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      MutableRef.set(editor.source, Option.none());
      const state = yield* whileRunning(editor, stateNow);

      assertSome(state, AppUpdateState.cases.Off.make({}));
    });
  });

  it.effect('says that it does not update where the program that runs lies in no app, and asks for nothing', () => {
    return Effect.gen(function* () {
      const editor = yield* freshEditor;

      const developed = {
        ...editor,
        app: {
          ...editor.app,
          bundle: Option.none<string>(),
        },
      };

      yield* offerEditor(editor);
      const states = yield* whileRunning(developed, statesTo('Off'));

      const kept = yield* keptEditors(editor);

      deepStrictEqual(stateKindsOf(states), ['Off']);
      deepStrictEqual(kept, []);
      assert.strictEqual(MutableRef.get(editor.server.listings), 0);
    });
  });
});
