// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { click, type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { DateTime, Effect, Exit } from 'effect';
import { createElement } from 'remix/component';

import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { FavoriteToggle } from '#src/features/results/ui/favorite-toggle/favorite-toggle.remix.tsx';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the star's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The generation the star marks.
 */
const GENERATION = generationRef('draft', 'job');

/**
 * When the generation was marked a favorite.
 */
const FAVORITED = DateTime.makeUnsafe('2026-11-21T10:00:00.000Z');

/**
 * The Studio failure the Worker answers with when the generation is gone.
 */
const GONE = NotFoundError.make({
  message: 'Generation not found',
});

/**
 * Renders the star of the given generation for the rest of the test.
 */
const renderToggle = (generation: typeof FavoriteStateSchema.Type) => {
  return renderScoped(
    createElement(FavoriteToggle, {
      generation,
    }),
  );
};

/**
 * Whether the star shows a favorite.
 */
const pressed = (view: ComponentView) => {
  return view.$('button')?.getAttribute('aria-pressed') === 'true';
};

/**
 * The star's title: what pressing it does, or why the last save failed.
 */
const titleOf = (view: ComponentView) => {
  return view.$('button')?.getAttribute('title') ?? '';
};

describe('Favorite toggle', () => {
  it.live('marks the generation a favorite through its Studio RPC', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        Favorite: Exit.succeed({
          ...GENERATION,
          favoritedAt: DateTime.formatIso(FAVORITED),
        }),
      });
      const view = yield* renderToggle(GENERATION);

      yield* click(view, 'button', (shown) => {
        return pressed(shown) && WORKER.called().length > 0;
      });

      assert.isTrue(pressed(view));
      assert.strictEqual(titleOf(view), 'Remove from favorites');
      assert.deepStrictEqual(WORKER.called(), ['Favorite']);
    });
  });

  it.live('unmarks a favorite through its Studio RPC', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        Unfavorite: Exit.succeed(GENERATION),
      });

      const view = yield* renderToggle({
        ...GENERATION,
        favoritedAt: FAVORITED,
      });

      yield* click(view, 'button', (shown) => {
        return !pressed(shown) && WORKER.called().length > 0;
      });

      assert.isFalse(pressed(view));
      assert.deepStrictEqual(WORKER.called(), ['Unfavorite']);
    });
  });

  it.live('shows the saved state again with the reason when saving fails', () => {
    return Effect.gen(function* () {
      WORKER.serve({
        Favorite: Exit.fail(GONE),
      });
      const view = yield* renderToggle(GENERATION);

      yield* click(view, 'button', (shown) => {
        return titleOf(shown) === GONE.message;
      });

      assert.isFalse(pressed(view));
      assert.strictEqual(titleOf(view), GONE.message);
    });
  });
});
