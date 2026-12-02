import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, String } from 'effect';

import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { described } from '#tests/helpers/commons-edits.ts';
import { firstDatedSnapshot } from '#tests/helpers/commons-search.ts';

layer(NodeServices.layer)('Commons provider setting', (it) => {
  it.effect.each<{
    readonly categories: string;
    readonly reasons: readonly string[];
    readonly status: Snapshot['setting']['status'];
  }>([
    {
      categories: 'Interior of churches in Germany|Berlin',
      reasons: ['Category: Interior of churches in Germany'],
      status: 'indoor',
    },
    {
      categories: 'Beer gardens in Bavaria|Berlin',
      reasons: ['Category: Beer gardens in Bavaria'],
      status: 'outdoor',
    },
    {
      categories: 'Streets in Hamburg|Exteriors of hotels',
      reasons: ['Category: Streets in Hamburg', 'Category: Exteriors of hotels'],
      status: 'outdoor',
    },
    {
      categories: 'Kitchens in Germany|Parks in Hamburg',
      reasons: ['Category: Kitchens in Germany', 'Category: Parks in Hamburg'],
      status: 'unknown',
    },
  ])('judges the categories $categories as $status', ({ categories, reasons, status }) => {
    return Effect.gen(function* () {
      const edit = yield* described('Categories', categories);
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.setting, {
        reasons,
        status,
      });
    });
  });

  it.effect('leaves the setting unknown with no evidence at all', () => {
    return Effect.gen(function* () {
      const snapshot = yield* firstDatedSnapshot(String.replace('"name": "Model"', '"name": "Other"'));

      assert.deepStrictEqual(snapshot.setting, {
        reasons: [],
        status: 'unknown',
      });
    });
  });
});
