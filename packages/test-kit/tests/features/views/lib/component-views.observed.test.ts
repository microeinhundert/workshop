// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Predicate } from 'effect';

import { heldAtAnyMoment, settled } from '#src/features/views/lib/component-views.ts';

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
      // The page's change notices arrive a task later; a transition's style lasts far longer.
      yield* Effect.sleep(Duration.millis(1));
      panel.toggleAttribute('data-closing', false);
      yield* settled(() => {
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
      yield* settled(() => {
        return document.querySelectorAll('span').length === 1;
      });

      assert.isFalse(closed());
    });
  });
});
