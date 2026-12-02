import { assert, describe, it } from '@effect/vitest';
import { MAX_TEXT_LENGTH } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import { Effect, Option, pipe, Schema, String, Struct } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { DEFAULT_SNAPSHOT_QUERY, SnapshotFilterNameSchema, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * Reads the filters an address carries.
 */
const decodeQuery = Schema.decodeEffect(SnapshotQuerySchema);

/**
 * The route a URL resolves to, if the route table resolves it.
 */
const routeOf = (url: string) => {
  return Option.map(StudioRoute.resolve(url), (resolution) => {
    return resolution.route;
  });
};

describe('Snapshot query', () => {
  it('names every filter of the query, and nothing else', () => {
    assert.sameMembers([...SnapshotFilterNameSchema.literals], Struct.keys(SnapshotQuerySchema.fields));
  });

  it.effect('reads the country, the place and the strictness of a location filter from an address', () => {
    return Effect.gen(function* () {
      const query = yield* decodeQuery({
        country: 'ES',
        locationEvidence: 'with-inferred',
        place: 'mallorca',
      });

      assert.deepStrictEqual(query, {
        ...DEFAULT_SNAPSHOT_QUERY,
        country: 'ES',
        locationEvidence: 'with-inferred',
        place: 'mallorca',
      });
    });
  });

  it.effect('starts every search with a strict location filter that names no country or place', () => {
    return Effect.gen(function* () {
      const query = yield* decodeQuery({});

      assert.deepStrictEqual(query, DEFAULT_SNAPSHOT_QUERY);
      assert.strictEqual(DEFAULT_SNAPSHOT_QUERY.locationEvidence, 'strict');
    });
  });

  it('reads the scene preset and the free text from the address', () => {
    const route = routeOf('/snapshots?scene=gastronomy&text=Sommer');

    assert.deepStrictEqual(
      route,
      Option.some(
        StudioRoute.Snapshots({
          search: {
            scene: 'gastronomy',
            text: 'Sommer',
          },
        }),
      ),
    );
  });

  it('prints the scene preset and the free text so that a shared link carries the search', () => {
    const route = StudioRoute.Snapshots({
      search: {
        scene: 'events',
        text: 'Köln',
      },
    });

    assert.strictEqual(StudioRoute.print(route), '/snapshots?scene=events&text=K%C3%B6ln');
  });

  it('cuts free text longer than the search takes at its limit', () => {
    const route = routeOf(`/snapshots?text=${pipe('a', String.repeat(MAX_TEXT_LENGTH + 1))}`);

    assert.deepStrictEqual(
      route,
      Option.some(
        StudioRoute.Snapshots({
          search: {
            text: pipe('a', String.repeat(MAX_TEXT_LENGTH)),
          },
        }),
      ),
    );
  });

  it('prints the default search as the plain address', () => {
    assert.strictEqual(StudioRoute.print(StudioRoute.Snapshots()), '/snapshots');
  });
});
