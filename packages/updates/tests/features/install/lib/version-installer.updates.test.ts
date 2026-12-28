import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, MutableRef, Number, Option, Path, Struct } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { offer, offeredUpdate, opened, openedToEnd } from '#tests/helpers/install-runs.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer, VIEWER_PROTOCOL } from '#tests/helpers/packaged-viewer.ts';
import { updateKindsOf, updateNow, updatesToReady, updatesToRest } from '#tests/helpers/update-states.ts';
import { nextVersion, startViewer } from '#tests/helpers/viewer-starts.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Updating an installed Version', (it) => {
  it.effect('gets a newer Version ready while the installed one is usable', () => {
    return Effect.gen(function* () {
      const { app, first, newer } = yield* offeredUpdate;

      const { before, updates } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          const states = yield* statesToEnd(install);

          return {
            before: Array.last(states),
            updates: yield* updatesToReady(install),
          };
        }),
      );

      assertSome(
        before,
        InstallState.cases.Installed.make({
          version: first.version,
        }),
      );
      deepStrictEqual(updateKindsOf(updates).slice(-4), ['Checking', 'Downloading', 'Unpacking', 'Ready']);
      assertSome(
        Array.last(updates),
        UpdateState.cases.Ready.make({
          version: newer.version,
        }),
      );
    });
  });

  it.effect('says which Version arrives, and how much of it has', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { app, newer } = yield* offeredUpdate;
      const updates = yield* opened(app, updatesToReady);
      const archive = yield* fileSystem.readFile(newer.file);

      const downloading = Array.filter(updates, UpdateState.guards.Downloading);
      const received = Array.map(downloading, Struct.get('received'));

      assertSome(
        Array.last(downloading),
        UpdateState.cases.Downloading.make({
          received: archive.length,
          size: archive.length,
          version: newer.version,
        }),
      );
      deepStrictEqual(received, Array.sort(received, Number.Order));
    });
  });

  it.effect('leaves the folder of the installed Version as it is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { app, first } = yield* offeredUpdate;
      const before = yield* fileSystem.stat(first.executable);

      yield* opened(app, updatesToReady);
      const after = yield* fileSystem.stat(first.executable);
      const versions = yield* fileSystem.readDirectory(path.join(app.folder, 'versions'));
      const left = yield* fileSystem.readDirectory(app.folder);

      deepStrictEqual(after, before);
      assert.sameMembers(versions, ['1.0.0', '1.1.0']);
      assert.sameMembers(left, ['accepted-list.json', 'versions']);
    });
  });

  it.effect('starts the newer Version from then on, and rests once it is started', () => {
    return Effect.gen(function* () {
      const { app, first, newer } = yield* offeredUpdate;

      const seen = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          const before = yield* nextVersion(install);

          yield* updatesToReady(install);
          const states = yield* statesToEnd(install);
          const after = yield* nextVersion(install);

          yield* startViewer(install);
          const resting = yield* updateNow(install);

          return {
            after,
            before,
            resting,
            shown: Array.last(states),
          };
        }),
      );

      const later = yield* openedToEnd(app);

      assertSome(seen.before, first);
      assertSome(Option.map(seen.after, Struct.get('version')), newer.version);
      assertSome(
        seen.shown,
        InstallState.cases.Installed.make({
          version: newer.version,
        }),
      );
      assertSome(seen.resting, UpdateState.cases.Idle.make({}));
      deepStrictEqual(later.installed, seen.after);
    });
  });

  it.effect.each<{
    readonly protocol: number;
    readonly version: string;
    readonly what: string;
  }>([
    {
      protocol: VIEWER_PROTOCOL,
      version: '1.0.0',
      what: 'the installed Version',
    },
    {
      protocol: VIEWER_PROTOCOL,
      version: '0.9.0',
      what: 'an older Version',
    },
    {
      protocol: VIEWER_PROTOCOL + 1,
      version: '2.0.0',
      what: 'a newer Version that does not fit',
    },
  ])('rests where the list has $what', ({ protocol, version }) => {
    return Effect.gen(function* () {
      const { app } = yield* offeredUpdate;

      const listed = yield* packagedViewer({
        protocol,
        version,
      });

      yield* offer(app, listed);
      const updates = yield* opened(app, updatesToRest);

      deepStrictEqual(updateKindsOf(updates), ['Checking', 'Idle']);
      deepStrictEqual(MutableRef.get(app.server.asked), []);
      deepStrictEqual(MutableRef.get(app.updateFailures), []);
    });
  });
});
