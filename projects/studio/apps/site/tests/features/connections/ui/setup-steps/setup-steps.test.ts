// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SetupSteps } from '#src/features/connections/ui/setup-steps/setup-steps.ts';

/**
 * The three setup steps.
 */
const steps = renderedView((h) => {
  return SetupSteps(h);
});

layer(TestHost.layer())('Setup steps', (it) => {
  it.effect('lists getting a key, connecting it and continuing in ChatGPT, in order', () => {
    return Effect.gen(function* () {
      const view = yield* steps;

      const titles = Array.from(view.querySelectorAll('ol > li h3'), (title) => {
        return title.textContent;
      });

      assert.deepStrictEqual(titles, ['Get your API key', 'Connect securely', 'Continue in ChatGPT']);
    });
  });

  it.effect('opens the BFL Dashboard in a new tab without handing it the page', () => {
    return Effect.gen(function* () {
      const view = yield* steps;

      const link = view.querySelector('a');

      assert.strictEqual(link?.textContent, 'BFL Dashboard');
      assert.strictEqual(link?.getAttribute('href'), 'https://dashboard.bfl.ai/');
      assert.strictEqual(link?.getAttribute('target'), '_blank');
      assert.strictEqual(link?.getAttribute('rel'), 'noopener');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* steps;

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
