// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { Effect, Option, Schema } from 'effect';

import { FavoriteToggleModel } from '#src/features/results/ui/favorite-toggle/favorite-toggle-messages.ts';
import { FavoriteToggle, FavoriteToggleNoDeps, ReadPressTime, SetFavorite } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import { FAVORITES_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { GENERATION, GONE, MARKED, withQueries } from '#tests/helpers/favorite-toggle-fixtures.ts';

layer(withQueries(SetFavorite.layer), {
  buildPerTest: true,
})('Favorite toggle', (it) => {
  it.effect('passes every accessibility check, unpressed and pressed', () => {
    return Effect.gen(function* () {
      const unpressed = yield* ssr(FavoriteToggle, {
        generation: GENERATION,
      });

      const pressed = yield* ssr(FavoriteToggle, {
        generation: MARKED,
      });

      const violations = [...(yield* accessibilityViolations(unpressed.container)), ...(yield* accessibilityViolations(pressed.container))];

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(pressed.container.querySelector('button')?.getAttribute('aria-pressed'), 'true');
    });
  });

  it('invalidates the favorites and queues the presses and choices of one generation', () => {
    const mark = SetFavorite.make(MARKED);

    const unmark = SetFavorite.make(GENERATION);

    const read = ReadPressTime.make({
      ...GENERATION,
      favorite: true,
    });

    assert.deepStrictEqual([mark.invalidates, unmark.invalidates], [[FAVORITES_TAG], [FAVORITES_TAG]]);
    assert.deepStrictEqual([mark.mode, read.mode], ['queue', 'queue']);
    assert.isDefined(mark.groupKey);
    assert.strictEqual(mark.groupKey, unmark.groupKey);
    assert.strictEqual(read.groupKey, mark.groupKey);
  });

  it.effect('keeps no choice or failure in a history entry, so a star restored after Back shows the saved state', () => {
    return Effect.gen(function* () {
      const { restore } = FavoriteToggleNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const saved = yield* Schema.decodeUnknownEffect(FavoriteToggleModel)(
        save(
          {
            choice: Option.some(true),
            failure: Option.some(GONE.message),
          },
          {
            generation: GENERATION,
          },
        ),
      );

      assert.deepStrictEqual(saved, {
        choice: Option.none(),
        failure: Option.none(),
      });
    });
  });
});
