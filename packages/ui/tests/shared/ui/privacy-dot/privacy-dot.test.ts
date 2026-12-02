// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { PrivacyDot } from '#src/shared/ui/privacy-dot/privacy-dot.ts';

layer(TestHost.layer())('Privacy dot view', (it) => {
  it.effect('draws a dot hidden from assistive technology', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return PrivacyDot(h);
      });

      const dot = view.querySelector('span');

      assert.strictEqual(dot?.getAttribute('aria-hidden'), 'true');
      assert.match(dot?.className ?? '', /^dot_\w+$/u);
    });
  });

  it.effect('passes every accessibility check beside the text that says what is private', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.p.children(PrivacyDot(h), 'Only you can see this');
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
