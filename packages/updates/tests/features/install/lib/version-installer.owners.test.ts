import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, ErrorReporter, Function, MutableRef, Option, String, Struct } from 'effect';

import { openVersionInstall } from '#src/features/install/lib/version-installer.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { bundleFiles } from '#tests/helpers/bundle-files.ts';
import { PLAYER, PLAYER_PROGRAM } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM, PLENTY, roomOf } from '#tests/helpers/install-platform.ts';
import { freshApp, offer, opened, retriedAfter } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, statesToEnd } from '#tests/helpers/install-states.ts';
import { offeringSource, versionOffer } from '#tests/helpers/offering-source.ts';
import { packagedViewer, VIEWER_PLATFORM } from '#tests/helpers/packaged-viewer.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';

/**
 * Offers a packaged player on the server of a source.
 */
const offerPlayer = versionOffer(PLAYER);

/**
 * A packaged player, whose Version says nothing of its own.
 */
const packagedPlayer = Effect.gen(function* () {
  const files = yield* bundleFiles(PLAYER_PROGRAM, '#!/bin/sh\n');

  const file = yield* packedArchive({
    files,
    name: 'player.tar.gz',
    program: PLAYER_PROGRAM,
  });

  return {
    file,
    platform: VIEWER_PLATFORM,
    version: VersionNumber.make('2.1.0'),
  };
});

/**
 * An app of the player whose source offers it, opened until it is installed, and what ran within its fetching: how
 * often it fetched, and the states up to the end of the last opening.
 */
const playerApp = Effect.gen(function* () {
  const offering = yield* offeringSource;
  const player = yield* packagedPlayer;
  const folder = yield* temporaryDirectory();
  const fetches = MutableRef.make(0);

  yield* offerPlayer(offering, player);

  const open = Effect.gen(function* () {
    const install = yield* openVersionInstall({
      aroundFetch: (fetch) => {
        return Effect.andThen(
          Effect.sync(() => {
            MutableRef.increment(fetches);
          }),
          fetch,
        );
      },
      folder,
      isFitting: Function.constTrue,
      onFailed: Function.constant(Effect.void),
      product: PLAYER,
      recordFile: 'player.json',
      source: Option.some(offering.source),
    });

    yield* statesToEnd(install);

    return yield* install.installed;
  }).pipe(Effect.scoped, Effect.provideService(FreeSpace, roomOf(MutableRef.make(PLENTY))));

  return {
    fetches,
    open,
    player,
  };
});

/**
 * What the owner's own log breaks with.
 */
const LOG_CRASH = 'the log is full';

/**
 * How an installation without a source ends before and after a retry where its owner crashes on hearing of each
 * failure, and the crashes that were reported meanwhile.
 */
const crashingOwner = Effect.gen(function* () {
  const folder = yield* temporaryDirectory();
  const crashes = MutableRef.make<readonly string[]>([]);

  const reporter = ErrorReporter.make(({ error }) => {
    MutableRef.update(crashes, Array.append(error.message));
  });

  const ends = yield* Effect.gen(function* () {
    const install = yield* openVersionInstall({
      folder,
      isFitting: Function.constTrue,
      onFailed: () => {
        return Effect.die(new Error(LOG_CRASH));
      },
      product: PLAYER,
      recordFile: 'player.json',
      source: Option.none(),
    });

    const first = yield* statesToEnd(install);

    yield* install.retry;
    const second = yield* statesToEnd(install);

    return [failureTag(first), failureTag(second)];
  }).pipe(Effect.scoped, Effect.provideService(FreeSpace, roomOf(MutableRef.make(PLENTY))), provideBuilt(ErrorReporter.layer([reporter])));

  return {
    crashes: MutableRef.get(crashes),
    ends,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('What an installation takes from its owner', (it) => {
  it.effect('installs a Version of a product that says nothing of its own', () => {
    return Effect.gen(function* () {
      const { open, player } = yield* playerApp;
      const installed = yield* open;
      const { executable } = yield* Effect.fromOption(installed);

      assertSome(Option.map(installed, Struct.get('version')), player.version);
      assert.isTrue(String.endsWith(executable, PLAYER_PROGRAM));
    });
  });

  it.effect('fetches within what the owner runs around it, and never where a Version is installed', () => {
    return Effect.gen(function* () {
      const { fetches, open } = yield* playerApp;

      yield* open;
      const afterFirst = MutableRef.get(fetches);

      yield* open;

      assert.strictEqual(afterFirst, 1);
      assert.strictEqual(MutableRef.get(fetches), 1);
    });
  });

  it.effect('tells the owner of each failure once, with the failure its state shows', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();
      const { failed, retried } = yield* retriedAfter(app, offer(app, viewer));

      assertNone(failureOf(retried));
      deepStrictEqual(MutableRef.get(app.failures), Array.fromOption(failureOf(failed)));
    });
  });

  it.effect('shows a failure and takes a retry although the owner crashes on hearing of it, and reports that crash', () => {
    return Effect.gen(function* () {
      const { crashes, ends } = yield* crashingOwner;

      deepStrictEqual(ends, [Option.some('SourceUnknown'), Option.some('SourceUnknown')]);
      deepStrictEqual(crashes, [LOG_CRASH, LOG_CRASH]);
    });
  });

  it.effect('tells the owner of nothing where nothing fails', () => {
    return Effect.gen(function* () {
      const app = yield* freshApp;
      const viewer = yield* packagedViewer();

      yield* offer(app, viewer);
      yield* opened(app, statesToEnd);

      deepStrictEqual(MutableRef.get(app.failures), []);
    });
  });
});
