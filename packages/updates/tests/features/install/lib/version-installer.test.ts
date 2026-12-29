import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Effect, FileSystem, MutableRef, Number, Option, Path, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, offer, opened, openedToEnd, unplug, VIEWER_RECORD } from '#tests/helpers/install-runs.ts';
import { failureOf, kindsOf, receivedOf, statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';

/**
 * How far a whole download may be reported: once as it starts, once for each thousandth, and once at its end.
 */
const MOST_REPORTS = 1002;

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Installing a Version', (it) => {
  it.effect('downloads, checks and unpacks the newest Version on the first opening', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);

      const { installed, states } = yield* openedToEnd(app);

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Installed']);
      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: viewer.version,
        }),
      );
      assertSome(Option.map(installed, Struct.get('version')), viewer.version);
    });
  });

  it.effect('installs a Version whose program runs, with the modes and links of the archive', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);

      const { installed } = yield* openedToEnd(app);
      const { executable } = yield* Effect.fromOption(installed);

      const { stdout } = yield* runProcess(
        ChildProcess.make(executable, [], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );

      const link = yield* fileSystem.readLink(path.join(path.dirname(executable), '..', 'Current'));

      assert.strictEqual(stdout, '1.0.0\n');
      assert.strictEqual(link, 'MacOS/Viewer');
    });
  });

  it.effect('reports the download as it grows, in a bounded number of steps', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      const states = yield* opened(app, statesToEnd);
      const { size } = yield* fileSystem.stat(viewer.file);
      const received = receivedOf(states);

      assert.isAtMost(received.length, MOST_REPORTS);
      assertSome(Array.head(received), 0);
      assertSome(Array.last(received), ByteSize.toNumberUnsafe(size));
      assert.deepStrictEqual(received, Array.sort(received, Number.Order));
    });
  });

  it.effect('leaves nothing but the installed Version and the number of the list, with its record under the name its owner gives', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      yield* opened(app, statesToEnd);
      const left = yield* fileSystem.readDirectory(app.folder);
      const kept = yield* fileSystem.readDirectory(path.join(app.folder, 'versions', '1.0.0'));

      assert.sameMembers(left, ['accepted-list.json', 'versions']);
      assert.sameMembers(kept, ['content', VIEWER_RECORD]);
    });
  });

  it.effect('finds the Version on a later opening without the network', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      yield* opened(app, statesToEnd);
      yield* unplug(app);

      const { installed, states } = yield* openedToEnd(app);

      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: viewer.version,
        }),
      );
      assertSome(Option.map(installed, Struct.get('version')), viewer.version);
      assert.strictEqual(MutableRef.get(app.server.asked).length, 1);
    });
  });

  it.effect('finds the Version although other files lie among the installed ones', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      yield* opened(app, statesToEnd);
      yield* fileSystem.writeFileString(path.join(app.folder, 'versions', '.DS_Store'), '');
      MutableRef.set(app.source, Option.none());
      const states = yield* opened(app, statesToEnd);

      assertNone(failureOf(states));
    });
  });

  it.effect('downloads the Version again where its program is gone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);

      const { installed } = yield* openedToEnd(app);
      const { executable } = yield* Effect.fromOption(installed);

      yield* fileSystem.remove(executable);
      const states = yield* opened(app, statesToEnd);
      const isBack = yield* fileSystem.exists(executable);

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Installed']);
      assert.isTrue(isBack);
    });
  });
});
