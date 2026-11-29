// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { Effect, Stream } from 'effect';

import type { ConnectionView } from '#src/features/connections/model/connection-view.ts';
import { clearOnEachSubmission } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { formFor, IDLE } from '#tests/helpers/connection-key-form-fixtures.ts';

/**
 * The label of the form's submit button for the given page.
 */
const submitLabelFor = Effect.fnUntraced(function* (view: ConnectionView) {
  const { container } = yield* ssr(formFor(view), {});

  return container.querySelector('#connect')?.textContent;
});

layer(TestHost.layer())('Connection key form', (it) => {
  it.effect('posts to the connection action, so it works without JavaScript', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(formFor(IDLE), {});

      const form = container.querySelector('form');

      assert.strictEqual(form?.id, 'connection-form');
      assert.strictEqual(form?.getAttribute('action'), '/actions/connection');
      assert.strictEqual(form?.getAttribute('method'), 'post');
      assert.strictEqual(container.querySelector('#connect')?.getAttribute('type'), 'submit');
    });
  });

  it.effect('names its submit after the saved key and a running verification, and locks while verifying', () => {
    return Effect.gen(function* () {
      const labels = [
        yield* submitLabelFor(IDLE),
        yield* submitLabelFor({
          ...IDLE,
          connected: true,
        }),
        yield* submitLabelFor({
          ...IDLE,
          busy: true,
        }),
      ];

      const { container } = yield* ssr(
        formFor({
          ...IDLE,
          busy: true,
        }),
        {},
      );

      assert.deepStrictEqual(labels, ['Connect BFL', 'Update connection', 'Verifying…']);
      assert.isTrue(container.querySelector<HTMLButtonElement>('#connect')?.disabled);
      assert.isTrue(container.querySelector('input')?.disabled);
    });
  });

  it.effect('clears an entered key once the page counts it submitted, keeping it while the form mounts', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(formFor(IDLE), {});
      const form = container.querySelector('form');
      const field = container.querySelector('input');
      assert.isNotNull(form);
      assert.isNotNull(field);

      field.setRangeText('bfl-test-private-key');
      yield* clearOnEachSubmission(form, Stream.make(0));
      const kept = field.value;
      yield* clearOnEachSubmission(form, Stream.make(0, 1));

      assert.deepStrictEqual([kept, field.value], ['bfl-test-private-key', '']);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(formFor(IDLE), {});

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
