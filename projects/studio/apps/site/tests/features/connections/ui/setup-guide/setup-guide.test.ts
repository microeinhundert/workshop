// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.ts';

/**
 * The setup guide.
 */
const guide = renderedView((h) => {
  return SetupGuide(h, {
    props: {
      connected: false,
    },
  });
});

layer(TestHost.layer())('Setup guide', (it) => {
  it.effect('is a section named by its heading, with the steps and a way back to the library', () => {
    return Effect.gen(function* () {
      const view = yield* guide;

      const section = view.querySelector('section');

      assert.strictEqual(section?.getAttribute('aria-labelledby'), 'guide-title');
      assert.strictEqual(view.querySelector('#guide-title')?.textContent, 'Get your key and connect it');
      assert.strictEqual(view.querySelectorAll('ol > li').length, 3);
      assert.strictEqual(view.querySelector('section > a')?.getAttribute('href'), '/library');
      assert.strictEqual(view.querySelector('section > a')?.textContent, 'Back to your library');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* guide;

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
