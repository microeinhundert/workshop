import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { firstOf, printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, MutableRef, Option, Record, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { failureReason } from '#src/features/install/model/failure-reason.ts';
import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import { PLAYER } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { describedIn, freshApp, listOtherwise, offer, offeredUpdate, opened, openedToEnd, type TestApp } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { updatesToReady, updatesToRest } from '#tests/helpers/update-states.ts';
import { pathIn } from '#tests/helpers/viewer-folders.ts';

/**
 * Why a list is refused that is older than one an app has accepted.
 */
const REPLAYED = 'The list is older than one that was accepted before.';

/**
 * What the server of an app's source offers now, to be offered once more later.
 */
const offeredNow = ({ server }: TestApp) => {
  return MutableRef.get(server.files);
};

/**
 * Why the updates of an app failed.
 */
const updateReasons = ({ updateFailures }: TestApp) => {
  return Array.map(MutableRef.get(updateFailures), failureReason);
};

/**
 * An app that has seen the list of a newer viewer, but not taken it, and whose source then offers what it did before:
 * the server of someone who wants it to stay with the older one.
 */
const replayed = Effect.gen(function* () {
  const app = yield* freshApp;
  const viewer = yield* packagedViewer();

  const later = yield* packagedViewer({
    protocol: 4,
    version: '1.1.0',
  });

  yield* offer(app, viewer);
  const before = offeredNow(app);

  yield* opened(app, statesToEnd);
  yield* offer(app, later);
  yield* opened(app, updatesToRest);
  MutableRef.set(app.server.files, before);

  return {
    app,
    viewer,
  };
});

// A test console per case, so each reads only what its own app logged.
layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Which Version lists an installation accepts', (it) => {
  it.effect('takes a Version from a list that the spare key alone has signed', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      const withSpareKey = {
        ...app,
        keyFile: app.spareKeyFile,
      };

      yield* offer(withSpareKey, viewer);
      const { installed, states } = yield* openedToEnd(app);

      assertNone(failureOf(states));
      assertSome(Option.map(installed, Struct.get('version')), viewer.version);
    });
  });

  it.effect('takes nothing from the list of another product that the same key has signed', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      const key = yield* readSigningKey(app.keyFile);
      const version = yield* describedIn(app);

      const text = yield* listSigner(PLAYER)(key, {
        sequence: 2,
        versions: [version],
      });

      MutableRef.update(app.server.files, Record.set('/list.json', new TextEncoder().encode(text)));
      const states = yield* opened(app, statesToEnd);
      const failure = yield* Effect.fromOption(failureOf(states));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
      deepStrictEqual(MutableRef.get(app.server.asked), []);
    });
  });

  it.effect('refuses a list older than one it accepted, after a restart too, and the installed Version stays in use', () => {
    return Effect.gen(function* () {
      const { app, viewer } = yield* replayed;

      yield* opened(app, updatesToRest);
      const { installed, states } = yield* openedToEnd(app);

      assertNone(failureOf(states));
      assertSome(Option.map(installed, Struct.get('version')), viewer.version);
      deepStrictEqual(Array.dedupe(updateReasons(app)), [REPLAYED]);
    });
  });

  it.effect('refuses an older list also where it has no Version yet', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      const before = offeredNow(app);

      yield* listOtherwise(app, {
        protocol: 4,
      });
      const first = yield* opened(app, statesToEnd);

      MutableRef.set(app.server.files, before);
      const states = yield* opened(app, statesToEnd);

      assertSome(failureTag(first), 'VersionMissing');
      deepStrictEqual(Option.map(failureOf(states), failureReason), Option.some(REPLAYED));
      deepStrictEqual(MutableRef.get(app.server.asked), []);
    });
  });

  it.effect('refuses an older list also where nothing else is known of the Versions any more', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* replayed;
      const history = yield* pathIn(app, 'history.json');

      yield* fileSystem.remove(history, {
        force: true,
      });
      yield* opened(app, updatesToRest);

      deepStrictEqual(updateReasons(app), [REPLAYED]);
    });
  });

  it.effect('takes a newer Version from the list after the one it accepted, and accepts the same list again', () => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      yield* opened(app, updatesToReady);
      yield* opened(app, updatesToRest);

      deepStrictEqual(updateReasons(app), []);
      assert.strictEqual(MutableRef.get(app.server.listings), 2);
    });
  });

  it.effect('goes on where the file with the number of the last list is damaged, which the log says once', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app } = yield* replayed;
      const accepted = yield* pathIn(app, 'accepted-list.json');

      yield* fileSystem.writeFileString(accepted, '{"sequence":');
      const { logLines } = yield* printedBy(opened(app, updatesToRest));
      const line = yield* firstOf(logLines);

      deepStrictEqual(updateReasons(app), []);
      deepStrictEqual(line, {
        annotations: {
          reason: 'SchemaError',
        },
        message: 'accepted_list_not_read',
      });

      const again = yield* printedBy(opened(app, updatesToRest));

      deepStrictEqual(again.logLines, []);
    });
  });
});
