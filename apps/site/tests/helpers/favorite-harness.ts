import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Locator } from '@effect/ui/testing';
import { DateTime, Option, Predicate, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListFavorites } from '#src/features/generations/client/listing-queries.ts';
import { SetFavorite } from '#src/features/results/client/favorite-commands.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { type CallFailure, callFailureMessage } from '#src/shared/model/call-failure.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The time the harness marks a favorite at, in place of the clock reading a star takes.
 */
export const MARKED_AT = DateTime.makeUnsafe('2026-01-01T00:00:00Z');

/**
 * What the harness is told: a press of one of its buttons, and how the command it issued ended.
 */
const HarnessMessage = UiSchema.TaggedEnum({
  Answered: {
    favorite: Schema.Boolean,
  },
  ClickedMark: {},
  ClickedMarkThenUnmark: {},
  ClickedUnmark: {},
  Failed: {
    message: Schema.String,
  },
});

/**
 * The answer a favorite command ended with, as the harness shows it.
 */
const answered = Command.match({
  onFailure: (failure: CallFailure) => {
    return HarnessMessage.Failed({
      message: callFailureMessage(failure),
    });
  },
  onSuccess: (state: typeof SetFavorite.success.Type) => {
    return HarnessMessage.Answered({
      favorite: Predicate.isNotUndefined(state.favoritedAt),
    });
  },
});

/**
 * The command that marks the generation the harness addresses a favorite.
 */
const mark = (ref: GenerationRef) => {
  return SetFavorite.make({
    ...ref,
    favoritedAt: MARKED_AT,
  }).pipe(answered);
};

/**
 * The command that unmarks the generation the harness addresses.
 */
const unmark = (ref: GenerationRef) => {
  return SetFavorite.make(ref).pipe(answered);
};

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
 * A component that sets the favorite state of the generation its props address and shows whether its details show a
 * favorite and how many favorites the favorites query holds.
 */
export const FavoriteHarness = Html.component({
  message: HarnessMessage,
  model: Schema.Struct({
    answer: Schema.String,
  }),
  name: 'FavoriteHarness',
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
    return {
      answer: '',
    };
  },
  update: ($, message) => {
    return HarnessMessage.match(message, {
      Answered: ({ favorite }) => {
        return {
          answer: favorite ? 'favorite' : 'not a favorite',
        };
      },
      ClickedMark: () => {
        return $.run(mark($.props));
      },
      ClickedMarkThenUnmark: () => {
        return $.run(mark($.props), unmark($.props));
      },
      ClickedUnmark: () => {
        return $.run(unmark($.props));
      },
      Failed: ({ message: failure }) => {
        return {
          answer: failure,
        };
      },
    });
  },
  view: (h, model) => {
    return h.div(
      h.p.attr('data-testid', 'star').children(starOf(h.queries.details)),
      h.p.attr('data-testid', 'count').children(countOf(h.queries.favorites)),
      h.output.children(model.answer),
      h.button.on('click', HarnessMessage.ClickedMark()).children('Mark'),
      h.button.on('click', HarnessMessage.ClickedUnmark()).children('Unmark'),
      h.button.on('click', HarnessMessage.ClickedMarkThenUnmark()).children('Choose twice'),
    );
  },
});

/**
 * Whether the harness's generation shows a favorite.
 */
export const STAR = Locator.testId('star');

/**
 * The favorites count the harness shows.
 */
export const COUNT = Locator.testId('count');
