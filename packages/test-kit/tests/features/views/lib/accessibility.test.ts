// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { accessibilityViolations } from '#src/features/views/lib/accessibility.ts';

/**
 * Renders markup into a fresh element of the test document.
 */
const rendered = (markup: string) => {
  const root = document.createElement('div');
  root.replaceChildren(document.createRange().createContextualFragment(markup));
  document.body.replaceChildren(root);

  return root;
};

describe('Accessibility violations', () => {
  it.effect('names the rule and the element of every violation', () => {
    return Effect.gen(function* () {
      const root = rendered('<button id="nameless"></button>');

      const violations = yield* accessibilityViolations(root);

      assert.deepStrictEqual(violations, ['button-name: #nameless']);
    });
  });

  it.effect('finds none in accessible markup outside any landmark', () => {
    return Effect.gen(function* () {
      const root = rendered('<button type="button">Save</button>');

      const violations = yield* accessibilityViolations(root);

      assert.deepStrictEqual(violations, []);
    });
  });
});
