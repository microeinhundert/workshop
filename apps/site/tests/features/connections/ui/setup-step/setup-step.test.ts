// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SetupStep } from '#src/features/connections/ui/setup-step/setup-step.ts';

/**
 * One numbered step in its list, as the setup steps hold it.
 */
const step = renderedView((h) => {
  return h.ol(
    SetupStep(h, {
      explanation: h.p.children('Paste the key here.'),
      props: {
        number: '02',
        title: 'Connect securely',
      },
    }),
  );
});

layer(TestHost.layer())('Setup step', (it) => {
  it.effect('titles its explanation and hides its decorative number from assistive technology', () => {
    return Effect.gen(function* () {
      const view = yield* step;

      assert.strictEqual(view.querySelector('li h3')?.textContent, 'Connect securely');
      assert.strictEqual(view.querySelector('li p')?.textContent, 'Paste the key here.');
      assert.strictEqual(view.querySelector('li > span')?.getAttribute('aria-hidden'), 'true');
      assert.strictEqual(view.querySelector('li > span')?.textContent, '02');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* step;

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
