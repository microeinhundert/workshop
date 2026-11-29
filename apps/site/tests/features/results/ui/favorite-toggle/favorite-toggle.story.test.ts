// @vitest-environment happy-dom

import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { FavoriteToggleMessage } from '#src/features/results/ui/favorite-toggle/favorite-toggle-messages.ts';
import { FavoriteToggleNoDeps, ReadPressTime, SetFavorite } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import { GENERATION, MARKED } from '#tests/helpers/favorite-toggle-fixtures.ts';

describe('Favorite toggle story', () => {
  it.effect('reads the press time into the choice it saves, and every press in the order it came', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(FavoriteToggleNoDeps, {
        generation: GENERATION,
      });

      story
        .send(FavoriteToggleMessage.ClickedToggle())
        .send(FavoriteToggleMessage.ClickedToggle())
        .expectHas(
          ReadPressTime.make({
            ...GENERATION,
            favorite: true,
          }),
        )
        .expectHas(
          ReadPressTime.make({
            ...GENERATION,
            favorite: false,
          }),
        )
        .resolve(
          ReadPressTime,
          FavoriteToggleMessage.CompletedReadPressTime({
            choice: MARKED,
          }),
        )
        .resolve(
          ReadPressTime,
          FavoriteToggleMessage.CompletedReadPressTime({
            choice: GENERATION,
          }),
        )
        .expectHas(SetFavorite.make(MARKED))
        .expectHas(SetFavorite.make(GENERATION))
        .resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite())
        .resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite());

      assert.deepStrictEqual(story.model.choice, Option.none());
    });
  });

  it.effect('keeps a choice only until its save is issued, so the star then follows its props', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(FavoriteToggleNoDeps, {
        generation: GENERATION,
      });

      story
        .send(FavoriteToggleMessage.ClickedToggle())
        .send(FavoriteToggleMessage.ClickedToggle())
        .resolve(
          ReadPressTime,
          FavoriteToggleMessage.CompletedReadPressTime({
            choice: MARKED,
          }),
        );

      assert.deepStrictEqual(story.model.choice, Option.some(false));

      story.resolve(
        ReadPressTime,
        FavoriteToggleMessage.CompletedReadPressTime({
          choice: GENERATION,
        }),
      );

      assert.deepStrictEqual(story.model.choice, Option.none());

      story.resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite()).resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite());

      assert.deepStrictEqual(story.model, {
        choice: Option.none(),
        failure: Option.none(),
      });
    });
  });
});
