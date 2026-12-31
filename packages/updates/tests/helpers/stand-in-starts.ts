import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Clock, Duration, Effect, FileSystem, Option, Path, Predicate, String, Tuple } from 'effect';
import { HttpClient, HttpClientError } from 'effect/http';

import { startApp } from '#src/features/app-update/lib/app-start.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { type HandOverStage, recordName } from '#src/features/app-update/model/hand-over-stage.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { bundledManifest } from '#tests/helpers/bundled-manifest.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { plainCopier } from '#tests/helpers/plain-copier.ts';
import { A_SOURCE } from '#tests/helpers/scripted-source.ts';
import { putStandIn, type StandInManner, type StandInPlaces, standInPlaces } from '#tests/helpers/stand-in-apps.ts';
import { CODE_HASH, WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * The places a stand-in for an app can lie at.
 */
const PLACES = Tuple.make('aside', 'bundle', 'staged');

/**
 * A place a stand-in for an app can lie at.
 */
type StandInPlace = (typeof PLACES)[number];

/**
 * Which build lies at each place, nothing at one it leaves out.
 */
export type PlacedBuilds = Partial<{ readonly [Key in StandInPlace]: string }>;

/**
 * The record a change has left: its stage, and how long ago the change began, just now where it does not say.
 */
export interface LeftRecord {
  readonly age?: Duration.Duration;
  readonly stage: HandOverStage;
}

/**
 * What is left of a change, for {@link leftHandOver} to build.
 */
export interface LeftHandOver {
  readonly builds: PlacedBuilds;
  /**
   * What the newer app does once it is opened. It confirms where a test says nothing else.
   */
  readonly manner?: StandInManner;
  readonly record?: LeftRecord;
}

/**
 * How an app of a test is started.
 */
export interface StandInStart {
  /**
   * The path it is opened from, the place where the app belongs where a test says no other.
   */
  readonly from?: string;
  /**
   * What reaches the source, nothing where a test says no other: a Mac without a network.
   */
  readonly network?: HttpClient.HttpClient;
  readonly places: StandInPlaces;
  /**
   * How the Mac looks at the seal of the newer app.
   */
  readonly seal?: AppSeal['Service'];
  /**
   * The source it was built with, one that no network leads to where a test does not say.
   */
  readonly source?: Option.Option<VersionSource>;
  /**
   * The build that runs.
   */
  readonly version: string;
}

/**
 * The number of the newer build, whose stand-in alone has a manner of its own.
 */
const NEWER_BUILD = '1.5.0';

/**
 * How long everything may take in a test, and what copies an app on every machine.
 */
export const SHORT_MEANS: Omit<typeof HandOverMeans.Service, 'opener'> = {
  asking: Duration.seconds(2),
  confirming: Duration.seconds(2),
  copier: plainCopier,
  ended: Duration.seconds(1),
  overdue: Duration.minutes(3),
  quitting: Duration.seconds(5),
  settling: Duration.millis(600),
};

/**
 * A Mac without a network: every request fails at once.
 */
const NO_NETWORK = HttpClient.make((request) => {
  return Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({
        request,
      }),
    }),
  );
});

/**
 * What the installation writes beside a fetched Version of the editor: that its list has said this of it.
 */
export const stagedVersion = (version: string): MacAppVersion => {
  return {
    archive: `app-${version}.tar.gz`,
    cdhash: CODE_HASH,
    minimumSystem: '13.0',
    platform: Platform.make('darwin-arm64'),
    sha256: String.repeat('0', 64),
    size: 1,
    unpackedSize: 1,
    version: VersionNumber.make(version),
  };
};

/**
 * Writes the record of a change as an app or the script has left it.
 */
const leaveRecord = Effect.fnUntraced(function* ({ bundle, record }: StandInPlaces, { age = Duration.zero, stage }: LeftRecord) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const now = yield* Clock.currentTimeMillis;
  const written = (now - Duration.toMillis(age)) / 1000;

  yield* writeFiles(record, {
    [recordName(stage)]: {
      bundle,
      version: NEWER_BUILD,
    },
  });
  yield* fileSystem.utimes(path.join(record, recordName(stage)), written, written);
});

/**
 * Builds what a change may have left by hand: which build lies where, and the record.
 */
export const leftHandOver = Effect.fnUntraced(function* ({ builds, manner = 'confirms', record }: LeftHandOver) {
  const places = yield* standInPlaces;

  const present = Array.getSomes(
    Array.map(PLACES, (place) => {
      return Option.map(Option.fromUndefinedOr(builds[place]), (build) => {
        return Tuple.make(place, build);
      });
    }),
  );

  yield* Effect.forEach(
    present,
    ([place, build]) => {
      return putStandIn(places[place], build, build === NEWER_BUILD ? manner : 'works');
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  if (Predicate.isNotUndefined(builds.staged)) {
    yield* writeFiles(places.folder, {
      [`versions/${builds.staged}/version.json`]: stagedVersion(builds.staged),
    });
  }

  if (Predicate.isNotUndefined(record)) {
    yield* leaveRecord(places, record);
  }

  return places;
});

/**
 * Starts the app of a test, and gives what it is to do.
 */
export const startedStandIn = Effect.fnUntraced(function* ({ from, network = NO_NETWORK, places, seal = WHOLE_SEAL, source, version }: StandInStart) {
  const manifest = yield* bundledManifest;
  const unreached = yield* A_SOURCE;

  const start = startApp({
    app: {
      bundle: Option.some(from ?? places.bundle),
      platform: Platform.make('darwin-arm64'),
      system: '27.3.1',
      version: VersionNumber.make(version),
    },
    folder: places.folder,
    product: EDITOR,
    source: source ?? Option.some(unreached),
  });

  return yield* start.pipe(
    Effect.provideService(
      HandOverMeans,
      HandOverMeans.of({
        ...SHORT_MEANS,
        opener: places.opener,
      }),
    ),
    Effect.provideService(HttpClient.HttpClient, network),
    Effect.provideService(AppManifest, manifest),
    Effect.provideService(AppSeal, seal),
  );
});
