import { Query } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Function, Match, Option, Struct } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { FAVORITE_SAVE, type FavoriteChoice } from '#src/features/results/client/favorite-choice.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { group } from '#tests/helpers/group-states.ts';
import { groupCard, imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The time a choice marks a favorite at.
 */
const MARKED_AT = DateTime.makeUnsafe('2026-01-01T00:00:00Z');

/**
 * The generation the choices address.
 */
const GENERATION = generationRef('draft', 'job-1');

/**
 * The choice that marks {@link GENERATION} a favorite.
 */
const MARK: FavoriteChoice = {
  ...GENERATION,
  favoritedAt: MARKED_AT,
};

/**
 * A finished member of a group, with the given request ID.
 */
const member = (requestId: string): typeof GroupItemSchema.Type => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    index: 0,
    requestId: RequestIdSchema.make(requestId),
    status: 'Ready',
  };
};

/**
 * A listing page of the chosen image, another image and a group.
 */
const LISTING: ListingPage = {
  generations: [imageCard('job-1'), imageCard('job-2'), groupCard('group')],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * The favorite times a listing page shows, one per card, none for a group.
 */
const listedMarks = (page: ListingPage) => {
  return Array.map(page.generations, (card) => {
    return Match.value(card).pipe(
      Match.when(
        {
          kind: 'group',
        },
        Function.constant('group'),
      ),
      Match.when(
        {
          kind: 'single',
        },
        (image) => {
          return image.favoritedAt;
        },
      ),
      Match.exhaustive,
    );
  });
};

describe('Favorite choice', () => {
  it('marks only the chosen member of a group the choice addresses', () => {
    const state = group({
      items: [member('job-1'), member('job-2')],
    });

    const shown = Query.applyPatches(FAVORITE_SAVE.optimistic(MARK), GroupStatus, Struct.pick(state, ['draftId', 'requestId']), state);

    assert.deepStrictEqual(
      Array.map(shown.items, (item) => {
        return item.favoritedAt;
      }),
      [MARKED_AT, undefined],
    );
  });

  it('marks only the chosen image of the image listing and the favorites', () => {
    const start = {};
    const images = Query.applyPatches(FAVORITE_SAVE.optimistic(MARK), ListImages, start, LISTING);
    const favorites = Query.applyPatches(FAVORITE_SAVE.optimistic(MARK), ListFavorites, start, LISTING);

    assert.deepStrictEqual(listedMarks(images), [MARKED_AT, undefined, 'group']);
    assert.deepStrictEqual(listedMarks(favorites), [MARKED_AT, undefined, 'group']);
  });

  it('unmarks the chosen image of a listing', () => {
    const marked: ListingPage = {
      ...LISTING,
      generations: [
        {
          ...imageCard('job-1'),
          favoritedAt: MARKED_AT,
        },
      ],
    };

    const shown = Query.applyPatches(FAVORITE_SAVE.optimistic(GENERATION), ListImages, {}, marked);

    assert.deepStrictEqual(listedMarks(shown), [undefined]);
  });
});
