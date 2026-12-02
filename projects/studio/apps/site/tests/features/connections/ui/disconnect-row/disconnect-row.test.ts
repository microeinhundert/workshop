// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect } from 'effect';

import { rowFor } from '#tests/helpers/disconnect-row-fixtures.ts';

layer(TestHost.layer())('Disconnect row', (it) => {
  it.effect('confirms the saved key and posts its removal to the disconnect action', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(rowFor(false), {});

      const form = container.querySelector('#disconnect-row form');

      assert.strictEqual(container.querySelector('#disconnect-row > span')?.textContent, 'A key is securely saved.');
      assert.strictEqual(form?.getAttribute('action'), '/actions/disconnect');
      assert.strictEqual(form?.getAttribute('method'), 'post');
      assert.strictEqual(container.querySelector('#disconnect')?.textContent, 'Remove saved key');
    });
  });

  it.effect('locks its button while a change is in flight', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(rowFor(true), {});

      assert.isTrue(container.querySelector<HTMLButtonElement>('#disconnect')?.disabled);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(rowFor(false), {});

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
