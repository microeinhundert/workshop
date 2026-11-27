import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { Option, Predicate, Schema, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListFavorites } from '#src/features/generations/client/listing-queries.ts';
import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { FavoriteToggleNoDeps } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * Whether the generation's details show a favorite, or `loading` before they arrive.
 */
const starOf = (details: AsyncResult.AsyncResult<typeof ResultInfo.success.Type, CallFailure>) => {
  return Option.match(AsyncResult.value(details), {
    onNone: () => {
      return 'loading';
    },
    onSome: (info) => {
      if (Predicate.isUndefined(info.favoritedAt)) {
        return 'unstarred';
      }

      return 'starred';
    },
  });
};

/**
 * The count of favorites the favorites query holds, or `loading` before its first page.
 */
const countOf = (favorites: AsyncResult.AsyncResult<typeof ListFavorites.success.Type, CallFailure>) => {
  return Option.match(AsyncResult.value(favorites), {
    onNone: () => {
      return 'loading';
    },
    onSome: (page) => {
      return `${page.generations.length} favorites`;
    },
  });
};

/**
 * A page that shows the star of the generation its props address, fed by the generation's details, with whether the
 * details show a favorite and how many favorites the favorites query holds.
 */
export const StarredPage = Html.component({
  message: UiSchema.TaggedEnum({}),
  model: Schema.Struct({}),
  name: 'StarredPage',
  props: GenerationRefSchema,
  queries: {
    details: {
      args: ({ props }) => {
        return props;
      },
      query: ResultInfo,
    },
    favorites: {
      args: () => {
        return {};
      },
      query: ListFavorites,
    },
  },
}).make({
  init: () => {
    return {};
  },
  update: {},
  view: (h) => {
    const generation = Option.match(AsyncResult.value(h.queries.details), {
      onNone: () => {
        return h.props;
      },
      onSome: (details): typeof FavoriteStateSchema.Type => {
        return Struct.pick(details, ['draftId', 'favoritedAt', 'requestId']);
      },
    });

    return h.main.children(
      h.p.attr('data-testid', 'star').children(starOf(h.queries.details)),
      h.p.attr('data-testid', 'count').children(countOf(h.queries.favorites)),
      FavoriteToggleNoDeps(h, {
        props: {
          generation,
        },
      }),
    );
  },
});

/**
 * Whether the page's generation details show a favorite.
 */
export const STAR = Locator.testId('star');

/**
 * The favorites count the page shows.
 */
export const COUNT = Locator.testId('count');

/**
 * The star.
 */
export const TOGGLE = HtmlLocator.role('button');
