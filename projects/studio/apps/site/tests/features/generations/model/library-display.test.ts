import { assert, describe, it } from '@effect/vitest';
import { Tuple } from 'effect';

import { emptyLibraryCopy, libraryLabel } from '#src/features/generations/model/library-display.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';

describe('Library display', () => {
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
    assert.deepStrictEqual([libraryLabel(filter), emptyLibraryCopy(filter, undefined).title], [label, title]);
  });

  it('names the words of a search that no image matches, and points to the whole library', () => {
    const copy = emptyLibraryCopy(undefined, LibrarySearchSchema.make('red coat'));

    assert.deepStrictEqual(copy, {
      text: 'None of your images has a prompt with “red coat”. Try other words.',
      title: 'No matching images',
    });
  });
});
