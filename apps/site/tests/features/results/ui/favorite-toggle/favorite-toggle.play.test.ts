// @vitest-environment happy-dom

import { HtmlPlay } from '@effect/ui/html/testing';
import { describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { SetFavorite } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { COUNT, STAR, StarredPage, TOGGLE } from '#tests/helpers/favorite-harness.ts';
import { GONE, withQueries } from '#tests/helpers/favorite-toggle-fixtures.ts';

describe('Favorite toggle play', () => {
  layer(withQueries(SetFavorite.layer), {
    buildPerTest: true,
  })('once saved', (it) => {
    it.effect('marks the generation a favorite and refetches the queries that show favorite marks', () => {
      return Effect.gen(function* () {
        const { ref } = yield* completed;
        const play = yield* HtmlPlay.make(StarredPage, ref);
        yield* play.expect(COUNT).toHaveText('0 favorites');
        yield* play.expect(TOGGLE).toHaveAttributes({
          'aria-label': 'Add to favorites',
          'aria-pressed': 'false',
        });

        yield* play.click(TOGGLE);

        yield* play.expect(STAR).toHaveText('starred');
        yield* play.expect(COUNT).toHaveText('1 favorites');
        yield* play.expect(TOGGLE).toHaveAttributes({
          'aria-label': 'Remove from favorites',
          'aria-pressed': 'true',
          title: 'Remove from favorites',
        });
      });
    });

    it.effect('unmarks a favorite and refetches the queries that show favorite marks', () => {
      return Effect.gen(function* () {
        const { ref } = yield* completed;
        const play = yield* HtmlPlay.make(StarredPage, ref);
        yield* play.click(TOGGLE);
        yield* play.expect(COUNT).toHaveText('1 favorites');

        yield* play.click(TOGGLE);

        yield* play.expect(STAR).toHaveText('unstarred');
        yield* play.expect(COUNT).toHaveText('0 favorites');
        yield* play.expect(TOGGLE).toHaveAttribute('aria-pressed', 'false');
      });
    });
  });

  layer(
    withQueries(
      SetFavorite.toLayer(() => {
        return Effect.never;
      }),
    ),
    {
      buildPerTest: true,
    },
  )('while it saves', (it) => {
    it.effect('shows the chosen state in the star and the details before the Worker answers', () => {
      return Effect.gen(function* () {
        const { ref } = yield* completed;
        const play = yield* HtmlPlay.make(StarredPage, ref);
        yield* play.expect(STAR).toHaveText('unstarred');

        yield* play.click(TOGGLE);

        yield* play.expect(STAR).toHaveText('starred');
        yield* play.expect(TOGGLE).toHaveAttribute('aria-pressed', 'true');
        yield* play.expect(COUNT).toHaveText('0 favorites');
      });
    });
  });

  layer(withQueries(SetFavorite.layer), {
    buildPerTest: true,
  })('when it fails to save', (it) => {
    it.effect('shows the saved state again and names the failure in its title', () => {
      return Effect.gen(function* () {
        const { ref } = yield* completed;

        const play = yield* HtmlPlay.make(StarredPage, {
          ...ref,
          requestId: RequestIdSchema.make('gone'),
        });

        yield* play.expect(STAR).toHaveText('loading');

        yield* play.click(TOGGLE);

        yield* play.expect(TOGGLE).toHaveAttributes({
          'aria-label': 'Add to favorites',
          'aria-pressed': 'false',
          title: GONE.message,
        });
        yield* play.expect(COUNT).toHaveText('0 favorites');
      });
    });
  });
});
