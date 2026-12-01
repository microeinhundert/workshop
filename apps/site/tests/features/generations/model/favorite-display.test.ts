import { assert, describe, it } from '@effect/vitest';
import { DateTime } from 'effect';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';

describe('Favorite display', () => {
  it.each([
    {
      favorite: true,
      view: {
        favoritedAt: DateTime.makeUnsafe('2026-11-21T10:00:00.000Z'),
      },
    },
    {
      favorite: false,
      view: {},
    },
  ])('reads a view with $view as a favorite: $favorite', ({ favorite, view }) => {
    assert.strictEqual(isFavorite(view), favorite);
  });
});
