import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Ref } from 'effect';

import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '#src/shared/model/snapshot-filters.ts';
import { eligible, onTestDay, providerAnswering, providerPaging, withProviders } from '#tests/helpers/snapshot-providers.ts';

describe('Snapshot search words', () => {
  it.effect('searches for the place alone under the default filters', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.none());

      yield* searchSnapshots({
        filters: DEFAULT_SNAPSHOT_FILTERS,
      }).pipe(withProviders(provider.provider));
      const searches = yield* Ref.get(provider.searches);

      assert.deepStrictEqual(
        Array.map(searches, (search) => {
          return search.query;
        }),
        ['Germany'],
      );
    });
  });

  it.effect('sends a scene preset and free text together on every request of the scan', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerPaging([eligible(1, 3), eligible(10, 3)]);

      yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          scene: 'gastronomy',
          text: 'Sommer',
        },
      }).pipe(withProviders(provider.provider));

      const searches = yield* Ref.get(provider.searches);

      assert.isTrue(
        Array.every(searches, (search) => {
          return /^Germany \("Biergarten" OR .*"café terrace".*\) Sommer$/u.test(search.query);
        }),
      );
      assert.strictEqual(searches.length, 2);
    });
  });

  it.effect('restores the other words when one is cleared', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.none());

      yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          text: 'Sommer',
        },
      }).pipe(withProviders(provider.provider));
      yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          scene: 'events',
        },
      }).pipe(withProviders(provider.provider));
      const searches = yield* Ref.get(provider.searches);

      assert.match(searches[0]?.query ?? '', /^Germany Sommer$/u);
      assert.match(searches[1]?.query ?? '', /^Germany \("Stadtfest"/u);
    });
  });

  it.effect('counts what the setting rule drops', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering(eligible(1, 2), Option.none());

      const page = yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          setting: 'indoor',
          settingMode: 'strict',
        },
      }).pipe(withProviders(provider.provider));

      assert.strictEqual(page.scan.dropped.setting, 2);
    });
  });

  it.effect('sends every provider the same words and the same area, built once for the scan', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const commons = yield* providerAnswering([], Option.none());

      const openverse = yield* providerAnswering([], Option.none(), {
        name: 'openverse',
      });

      yield* searchSnapshots({
        filters: {
          ...DEFAULT_SNAPSHOT_FILTERS,
          place: 'berlin',
          scene: 'events',
        },
      }).pipe(withProviders(commons.provider, openverse.provider));

      const asked = yield* Effect.all([Ref.get(commons.searches), Ref.get(openverse.searches)], {
        concurrency: 1,
      });

      assert.deepStrictEqual(
        Array.map(asked, (searches) => {
          return Array.map(searches, (search) => {
            return [search.query, search.area];
          });
        }),
        Array.replicate([[asked[0]?.[0]?.query, asked[0]?.[0]?.area]], 2),
      );
      assert.isTrue(Option.isSome(asked[1]?.[0]?.area ?? Option.none()));
    });
  });
});
