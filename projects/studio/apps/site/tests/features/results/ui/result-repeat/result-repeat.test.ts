// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect } from 'effect';

import { REPEAT_PAGE, RepeatHost } from '#tests/helpers/result-repeat-fixtures.ts';

layer(TestHost.layer())('Result repeat', (it) => {
  it.effect('disables the button while a repeat submits, and links to the repeat once it is ready', () => {
    return Effect.gen(function* () {
      const submitting = yield* ssr(RepeatHost, {
        isReady: false,
        isSubmitting: true,
      });

      const ready = yield* ssr(RepeatHost, {
        isReady: true,
        isSubmitting: false,
      });

      assert.isTrue(submitting.container.querySelector<HTMLButtonElement>('#repeat')?.disabled);
      assert.strictEqual(submitting.container.querySelector('#repeat-notice')?.textContent, 'Submitting a repeat. It is a new paid image.');
      assert.strictEqual(ready.container.querySelector('#repeat-notice')?.textContent, 'The repeat is ready.');
      assert.strictEqual(ready.container.querySelector('#repeat-link')?.getAttribute('href'), REPEAT_PAGE);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(RepeatHost, {
        isReady: true,
        isSubmitting: false,
      });

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
