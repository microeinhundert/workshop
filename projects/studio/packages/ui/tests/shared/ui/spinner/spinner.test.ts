// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { Spinner } from '#src/shared/ui/spinner/spinner.ts';

layer(TestHost.layer())('Spinner view', (it) => {
  it.effect('draws a ring hidden from assistive technology', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.p.children('Saving', Spinner(h));
      });

      const ring = view.querySelector('span');

      assert.strictEqual(ring?.getAttribute('aria-hidden'), 'true');
      assert.match(ring?.className ?? '', /^spinner_\w+$/u);
    });
  });

  it.effect('draws the larger ring of a full-screen state', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Spinner(h, {
          props: {
            isLarge: true,
          },
        });
      });

      assert.match(view.querySelector('span')?.className ?? '', /^spinner_\w+ large_\w+$/u);
    });
  });

  it.effect('passes every accessibility check beside the text that names the state', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.p.children('Saving', Spinner(h));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
