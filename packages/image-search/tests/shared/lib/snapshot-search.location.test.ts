import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Ref } from 'effect';

import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '#src/shared/model/snapshot-filters.ts';
import type { SnapshotSearchStart } from '#src/shared/model/snapshot-page.ts';
import { SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';
import { idsOf, onTestDay, providerAnswering } from '#tests/helpers/snapshot-providers.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * A search for photographs taken in Germany, as a strict location filter asks.
 */
const IN_GERMANY: SnapshotSearchStart = {
  filters: {
    ...DEFAULT_SNAPSHOT_FILTERS,
    country: 'DE',
  },
};

/**
 * Candidates of every kind of location evidence, and one in Spain: ids 1 to 5.
 */
const CANDIDATES = [
  snapshotWith(1, {
    location: {
      country: 'DE',
      evidence: 'gps',
      point: {
        lat: 52.52,
        lon: 13.4,
      },
    },
  }),
  snapshotWith(2, {
    location: {
      country: 'DE',
      evidence: 'metadata',
    },
  }),
  snapshotWith(3, {
    location: {
      country: 'DE',
      evidence: 'inferred',
    },
  }),
  snapshotWith(4),
  snapshotWith(5, {
    location: {
      country: 'ES',
      evidence: 'gps',
      point: {
        lat: 39.57,
        lon: 2.65,
      },
    },
  }),
];

describe('Snapshot search by location', () => {
  it.effect('keeps only the camera-supported and metadata-supported locations of the country under a strict filter, and counts the rest', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering(CANDIDATES, Option.none());

      const page = yield* searchSnapshots(IN_GERMANY).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), ['commons:1', 'commons:2']);
      assert.strictEqual(page.scan.dropped.location, 3);
    });
  });

  it.effect('admits the inferred locations of the country when the filter asks for them, and never an unknown one', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering(CANDIDATES, Option.none());

      const page = yield* searchSnapshots({
        filters: {
          ...IN_GERMANY.filters,
          locationEvidence: 'with-inferred',
        },
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), ['commons:1', 'commons:2', 'commons:3']);
    });
  });

  it.effect('asks the provider for the box of the place a shortcut names', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.none());

      yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          place: 'mainz',
        },
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      const searches = yield* Ref.get(provider.searches);

      assert.deepStrictEqual(
        Array.map(searches, (search) => {
          return search.area;
        }),
        [
          Option.some({
            east: 8.4,
            north: 50.03,
            south: 49.93,
            west: 8.15,
          }),
        ],
      );
    });
  });

  it.effect('asks the provider for no area while the filters name no place or country', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.none());

      yield* searchSnapshots({
        filters: DEFAULT_SNAPSHOT_FILTERS,
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      const searches = yield* Ref.get(provider.searches);

      assert.deepStrictEqual(
        Array.map(searches, (search) => {
          return search.area;
        }),
        [Option.none()],
      );
    });
  });

  it.effect('checks a shortcut after enrichment too: a camera coordinate outside its box is dropped', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering(CANDIDATES, Option.none());

      const page = yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          place: 'berlin',
        },
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), ['commons:1']);
    });
  });
});
