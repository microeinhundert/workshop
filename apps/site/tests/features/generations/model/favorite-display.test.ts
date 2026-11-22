import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option } from 'effect';

import { favoriteLabel, isFavorite, shownFavorite } from '#src/features/generations/model/favorite-display.ts';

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

  it.each([
    {
      choice: Option.none(),
      hasFailed: false,
      label: 'the saved state before any choice',
      shown: true,
    },
    {
      choice: Option.some(false),
      hasFailed: false,
      label: 'the chosen state while it is saved',
      shown: false,
    },
    {
      choice: Option.some(false),
      hasFailed: true,
      label: 'the saved state again once the choice failed',
      shown: true,
    },
  ])('shows $label', ({ choice, hasFailed, shown }) => {
    assert.strictEqual(shownFavorite(true, choice, hasFailed), shown);
  });

  it.each([
    {
      favorite: true,
      label: 'Remove from favorites',
    },
    {
      favorite: false,
      label: 'Add to favorites',
    },
  ])('labels the toggle of a shown favorite ($favorite) "$label"', ({ favorite, label }) => {
    assert.strictEqual(favoriteLabel(favorite), label);
  });
});
