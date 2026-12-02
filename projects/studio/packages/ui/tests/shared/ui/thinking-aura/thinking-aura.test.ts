// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ThinkingAura } from '#src/shared/ui/thinking-aura/thinking-aura.ts';

layer(TestHost.layer())('Thinking aura view', (it) => {
  it.effect('draws four orbs in the thinking tone, hidden from assistive technology', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ThinkingAura(h);
      });

      const aura = view.querySelector('span');

      assert.strictEqual(aura?.getAttribute('aria-hidden'), 'true');
      assert.strictEqual(aura?.dataset.tone, 'thinking');
      assert.isUndefined(aura?.dataset.screen);
      assert.strictEqual(aura?.children.length, 4);
    });
  });

  it.effect('fills a whole screen in the tone of failed work', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ThinkingAura(h, {
          props: {
            isScreen: true,
            tone: 'failed',
          },
        });
      });

      const aura = view.querySelector('span');

      assert.strictEqual(aura?.dataset.screen, '');
      assert.strictEqual(aura?.dataset.tone, 'failed');
    });
  });

  it.effect('passes every accessibility check behind the text that names the state', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(ThinkingAura(h), h.p.children('Generating'));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
