import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Duration, Effect, MutableRef, Option, pipe, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { UpdateState } from '#src/features/install/model/update-state.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { describedIn, offer, offeredUpdate, opened } from '#tests/helpers/install-runs.ts';
import { kindsOf, statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { untilNextLook, updateKindsOf, updateNow, updatesToReady } from '#tests/helpers/update-states.ts';
import { viewersOf } from '#tests/helpers/viewer-folders.ts';
import { nextVersion } from '#tests/helpers/viewer-starts.ts';

/**
 * How often the disk is asked for its room while an update waits for it.
 */
const POLL = Duration.seconds(10);

/**
 * How long an app stays open between two looks for an update.
 */
const INTERVAL = Duration.hours(4);

/**
 * The room the disk of an app has: a tenth of a megabyte, less than any viewer of a test needs.
 */
const LITTLE = 100_000;

/**
 * An app whose source offers a newer viewer that its disk has no room for, with how much that one needs. It is closed.
 */
const withoutRoom = Effect.gen(function* () {
  const update = yield* offeredUpdate;
  const { size, unpackedSize } = yield* describedIn(update.app);

  MutableRef.set(update.app.free, LITTLE);

  return {
    ...update,
    needed: size + unpackedSize,
  };
});

/**
 * How many bytes an installation says a newer Version waits for, none where it waits for none.
 */
const missingNow = Effect.fnUntraced(function* (install: VersionInstall) {
  const update = yield* updateNow(install);

  return pipe(update, Option.filter(UpdateState.guards.WaitingForRoom), Option.map(Struct.get('missing')));
});

layer(INSTALL_PLATFORM)('Updating on a disk without room', (it) => {
  it.effect('says how much the newer Version needs, and leaves what is installed as it is', () => {
    return Effect.gen(function* () {
      const { app, first, needed, newer } = yield* withoutRoom;

      const seen = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* untilNextLook(POLL);
          const states = yield* statesToEnd(install);

          return {
            installed: yield* nextVersion(install),
            kinds: kindsOf(states),
            update: yield* updateNow(install),
          };
        }),
      );

      const left = yield* viewersOf(app);

      assertSome(
        seen.update,
        UpdateState.cases.WaitingForRoom.make({
          missing: needed - LITTLE,
          version: newer.version,
        }),
      );
      deepStrictEqual(seen.kinds, ['Installed']);
      assertSome(seen.installed, first);
      deepStrictEqual(left, ['1.0.0']);
      deepStrictEqual(Array.map(MutableRef.get(app.updateFailures), Struct.get('_tag')), ['DiskFull']);
    });
  });

  it.effect('says how much is still missing as room is freed, and brings the Version once there is enough', () => {
    return Effect.gen(function* () {
      const { app, needed } = yield* withoutRoom;

      const { missing, updates } = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* untilNextLook(POLL);
          MutableRef.set(app.free, needed - 1);
          yield* TestClock.adjust(POLL);
          yield* untilNextLook(POLL);
          const stillMissing = yield* missingNow(install);

          MutableRef.set(app.free, needed);
          yield* TestClock.adjust(POLL);

          return {
            missing: stillMissing,
            updates: yield* updatesToReady(install),
          };
        }),
      );

      assertSome(missing, 1);
      deepStrictEqual(updateKindsOf(updates).slice(-1), ['Ready']);
      // The room is asked of the disk alone.
      assert.strictEqual(MutableRef.get(app.server.listings), 2);
      assert.strictEqual(MutableRef.get(app.updateFailures).length, 1);
    });
  });

  it.effect('looks again after hours, and waits for no room once nothing newer is offered', () => {
    return Effect.gen(function* () {
      const { app } = yield* withoutRoom;
      const viewer = yield* packagedViewer();

      const resting = yield* opened(
        app,
        Effect.fnUntraced(function* (install) {
          yield* untilNextLook(POLL);
          yield* offer(app, viewer);
          yield* TestClock.adjust(INTERVAL);
          yield* untilNextLook(INTERVAL);

          return yield* updateNow(install);
        }),
      );

      assertSome(resting, UpdateState.cases.Idle.make({}));
    });
  });
});
