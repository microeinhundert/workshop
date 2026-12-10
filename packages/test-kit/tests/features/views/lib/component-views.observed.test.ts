// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Predicate } from 'effect';

import { heldAtAnyMoment, quiet, settled } from '#src/features/views/lib/component-views.ts';

/**
 * Whether the page holds an element marked as closing.
 */
const isClosing = () => {
  return Predicate.isNotNull(document.querySelector('[data-closing]'));
};

describe('Component views, a passing state', () => {
  it.live('records a state that came and went between two looks', () => {
    return Effect.gen(function* () {
      const panel = document.createElement('div');
      document.body.replaceChildren(panel);
      const closed = yield* heldAtAnyMoment(isClosing);

      panel.toggleAttribute('data-closing', true);
      // The page reports its changes a microtask later; a timer task lets that notice run, as a transition's style
      // does.
      yield* Effect.sleep(Duration.millis(1));
      panel.toggleAttribute('data-closing', false);
      yield* settled('the closing style is gone', () => {
        return !isClosing();
      });

      assert.deepStrictEqual(
        {
          ever: closed(),
          now: isClosing(),
        },
        {
          ever: true,
          now: false,
        },
      );
    });
  });

  it.live('does not record a state that never held', () => {
    return Effect.gen(function* () {
      document.body.replaceChildren(document.createElement('div'));
      const closed = yield* heldAtAnyMoment(isClosing);

      document.body.append(document.createElement('span'));
      yield* quiet(closed);

      assert.isFalse(closed());
    });
  });
});
