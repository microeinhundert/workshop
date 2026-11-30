import { assert, describe, it } from '@effect/vitest';
import { MAX_TEXT_LENGTH } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { Option, pipe, String, Struct } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SnapshotFilterNameSchema, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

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

  it('leaves out free text longer than the search takes', () => {
    const route = routeOf(`/snapshots?text=${pipe('a', String.repeat(MAX_TEXT_LENGTH + 1))}`);

    assert.deepStrictEqual(route, Option.some(StudioRoute.Snapshots()));
  });

  it('prints the default search as the plain address', () => {
    assert.strictEqual(StudioRoute.print(StudioRoute.Snapshots()), '/snapshots');
  });
});
