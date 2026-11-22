import { assert, describe, it } from '@effect/vitest';

import { collectionLabel, emptyCollectionCopy } from '#src/features/generations/model/gallery-display.ts';

describe('Gallery display by filter', () => {
  it.each([
    {
      filter: undefined,
      label: 'ALL GENERATIONS',
      title: 'Your collection starts here.',
    },
    {
      filter: 'favorites',
      label: 'FAVORITES',
      title: 'No favorites yet.',
    },
  ] as const)('labels the $label page and invites "$title" while it is empty', ({ filter, label, title }) => {
    assert.deepStrictEqual([collectionLabel(filter), emptyCollectionCopy(filter).title], [label, title]);
  });
});
