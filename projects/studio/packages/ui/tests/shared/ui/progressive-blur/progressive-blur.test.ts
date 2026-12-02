// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ProgressiveBlur } from '#src/shared/ui/progressive-blur/progressive-blur.ts';

layer(TestHost.layer())('Progressive blur view', (it) => {
  it.effect('is strongest at the top unless named, hidden from assistive technology and placed by its class', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ProgressiveBlur(h).class('placed');
      });

      const blur = view.querySelector('div');

      assert.strictEqual(blur?.getAttribute('aria-hidden'), 'true');
      assert.strictEqual(blur?.dataset.edge, 'top');
      assert.match(blur?.className ?? '', /^blur_\w+ placed$/u);
    });
  });

  it.effect('is strongest at the bottom when named', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ProgressiveBlur(h, {
          props: {
            edge: 'bottom',
          },
        });
      });

      assert.strictEqual(view.querySelector('div')?.dataset.edge, 'bottom');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ProgressiveBlur(h);
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
