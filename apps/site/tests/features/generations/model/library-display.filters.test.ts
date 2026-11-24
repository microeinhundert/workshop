import { assert, describe, it } from '@effect/vitest';
import { Tuple } from 'effect';

import { emptyLibraryCopy, libraryLabel } from '#src/features/generations/model/library-display.ts';

describe('Library display by filter', () => {
  it.each(
    Tuple.make(
      {
        filter: undefined,
        label: 'Library',
        title: 'Your library starts here',
      },
      {
        filter: 'favorites',
        label: 'Favorites',
        title: 'No favorites yet',
      },
    ),
  )('labels the $label page and invites "$title" while it is empty', ({ filter, label, title }) => {
    assert.deepStrictEqual([libraryLabel(filter), emptyLibraryCopy(filter).title], [label, title]);
  });
});
