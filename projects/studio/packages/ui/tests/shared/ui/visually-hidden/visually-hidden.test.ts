// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { VISUALLY_HIDDEN } from '#src/shared/ui/visually-hidden/visually-hidden.ts';

layer(TestHost.layer())('VISUALLY_HIDDEN class', (it) => {
  it.effect('is the scoped class an element takes to be read by assistive technology only', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.p.children('Filters ', h.span.class(VISUALLY_HIDDEN).children('active'));
      });

      assert.match(view.querySelector('span')?.className ?? '', /^hidden_\w+$/u);
    });
  });

  it.effect('leaves its words in the accessible name of the element that holds them', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.button.children('Filters ', h.span.class(VISUALLY_HIDDEN).children('active'));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(view.querySelector('button')?.textContent, 'Filters active');
    });
  });
});
