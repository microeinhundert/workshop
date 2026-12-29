import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, ErrorReporter, Function, MutableRef, Option, String, Struct } from 'effect';

import { openVersionInstall } from '#src/features/install/lib/version-installer.ts';
import type { FetchPurpose } from '#src/features/install/model/install-settings.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { bundleFiles } from '#tests/helpers/bundle-files.ts';
import { PLAYER, PLAYER_PROGRAM, VIEWER } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM, PLENTY, roomOf } from '#tests/helpers/install-platform.ts';
import { freshApp, offer, offeredUpdate, opened, retriedAfter, VIEWER_RECORD } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, statesToEnd } from '#tests/helpers/install-states.ts';
import { offeringSource, versionOffer } from '#tests/helpers/offering-source.ts';
import { packagedViewer, VIEWER_PLATFORM } from '#tests/helpers/packaged-viewer.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';
import { updatesToReady, updatesToRest } from '#tests/helpers/update-states.ts';
import { nextVersion } from '#tests/helpers/viewer-starts.ts';

/**
 * Offers a packaged player on the server of a source.
 */
const offerPlayer = versionOffer(PLAYER);

/**
 * A packaged player, whose Version says nothing of its own.
 */
const packagedPlayer = Effect.fnUntraced(function* (version: string) {
  const files = yield* bundleFiles(PLAYER_PROGRAM, '#!/bin/sh\n');

  const file = yield* packedArchive({
    files,
    name: 'player.tar.gz',
    program: PLAYER_PROGRAM,
  });

  return {
    file,
    platform: VIEWER_PLATFORM,
    version: VersionNumber.make(version),
  };
});

/**
 * An app of the player whose source offers it, how to open it for as long as an effect takes, and what it fetched for.
 */
const playerApp = Effect.gen(function* () {
  const offering = yield* offeringSource;
  const player = yield* packagedPlayer('2.1.0');
  const folder = yield* temporaryDirectory();
  const fetches = MutableRef.make<readonly FetchPurpose[]>([]);

  yield* offerPlayer(offering, player);

  const opening = openVersionInstall({
    aroundFetch: (fetch, purpose) => {
      return Effect.andThen(
        Effect.sync(() => {
          MutableRef.update(fetches, Array.append(purpose));
        }),
        fetch,
      );
    },
    folder,
    isFitting: Function.constTrue,
    onFailed: Function.constant(Effect.void),
    onRefused: Function.constant(Effect.void),
    product: PLAYER,
    recordFile: 'player.json',
    source: Option.some(offering.source),
  });

  /**
   * Opens the app for as long as the effect runs, which gets the player's installation.
   */
  const open = <Value, Failure, Requirements>(use: (install: VersionInstall) => Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.flatMap(opening, use).pipe(Effect.scoped, Effect.provideService(FreeSpace, roomOf(MutableRef.make(PLENTY))));
  };

  return {
    fetches,
    offering,
    open,
    player,
  };
});

/**
 * What the fetching of an update breaks with.
 */
const FETCH_CRASH = 'the trace is broken';

/**
 * What comes of a look for an update of an installed viewer where what its owner runs around it crashes: the failures
 * the owner was told of, and the crashes that were reported.
 */
const crashingUpdate = Effect.gen(function* () {
  const { app } = yield* offeredUpdate;
  const crashes = MutableRef.make<readonly string[]>([]);
  const failures = MutableRef.make<readonly string[]>([]);

  const reporter = ErrorReporter.make(({ error }) => {
    MutableRef.update(crashes, Array.append(error.message));
  });

  const opening = openVersionInstall({
    aroundFetch: () => {
      return Effect.die(new Error(FETCH_CRASH));
    },
    folder: app.folder,
    isFitting: Function.constTrue,
    onFailed: ({ _tag }, purpose) => {
      return Effect.sync(() => {
        MutableRef.update(failures, Array.append(`${purpose}: ${_tag}`));
      });
    },
    onRefused: Function.constant(Effect.void),
    product: VIEWER,
    recordFile: VIEWER_RECORD,
    source: MutableRef.get(app.source),
  });

  yield* Effect.flatMap(opening, updatesToRest).pipe(Effect.scoped, Effect.provideService(FreeSpace, roomOf(MutableRef.make(PLENTY))), provideBuilt(ErrorReporter.layer([reporter])));

  return {
    crashes: MutableRef.get(crashes),
    failures: MutableRef.get(failures),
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
      onRefused: Function.constant(Effect.void),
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

      const installed = yield* open((install) => {
        return Effect.andThen(statesToEnd(install), nextVersion(install));
      });

      const { executable } = yield* Effect.fromOption(installed);

      assertSome(Option.map(installed, Struct.get('version')), player.version);
      assert.isTrue(String.endsWith(executable, PLAYER_PROGRAM));
    });
  });

  it.effect('fetches within what the owner runs around it, and says what for', () => {
    return Effect.gen(function* () {
      const { fetches, offering, open } = yield* playerApp;
      const newer = yield* packagedPlayer('2.2.0');

      yield* open(statesToEnd);
      const onFirst = MutableRef.get(fetches);

      yield* offerPlayer(offering, newer);
      yield* open(updatesToReady);

      deepStrictEqual(onFirst, ['install']);
      deepStrictEqual(MutableRef.get(fetches), ['install', 'update']);
    });
  });

  it.effect('runs nothing of the owner around a look that fetches no Version', () => {
    return Effect.gen(function* () {
      const { fetches, offering, open } = yield* playerApp;

      yield* open(statesToEnd);
      yield* open(updatesToRest);
      MutableRef.set(offering.server.files, {});
      yield* open(updatesToRest);

      deepStrictEqual(MutableRef.get(fetches), ['install']);
    });
  });

  it.effect('reports a crash of an update, tells the owner of it and rests', () => {
    return Effect.gen(function* () {
      const { crashes, failures } = yield* crashingUpdate;

      deepStrictEqual(crashes, [FETCH_CRASH]);
      deepStrictEqual(failures, ['update: LibraryUnusable']);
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
