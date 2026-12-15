// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/views';
import { Array, Effect, Option } from 'effect';

import type { ConnectionKeyFormProps } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { IDLE_FORM } from '#tests/helpers/connection-key-form-fixtures.ts';

/**
 * The label of the form's submit button for the given props.
 */
const submitLabelFor = Effect.fnUntraced(function* (props: typeof ConnectionKeyFormProps.Type) {
  const { container } = yield* ssr(ConnectionKeyForm, props);

  return container.querySelector('#connect')?.textContent;
});

layer(TestHost.layer())('Connection key form', (it) => {
  it.effect('posts to the connection action, so it works without JavaScript, and leaves the checks to the Worker', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(ConnectionKeyForm, IDLE_FORM);

      const form = container.querySelector('form');
      const input = container.querySelector('input');

      assert.strictEqual(form?.id, 'connection-form');
      assert.strictEqual(form?.getAttribute('action'), '/actions/connection');
      assert.strictEqual(form?.getAttribute('method'), 'post');
      assert.isTrue(form?.hasAttribute('novalidate'));
      assert.strictEqual(container.querySelector('#connect')?.getAttribute('type'), 'submit');
      assert.deepStrictEqual(
        Array.map(['required', 'minlength', 'maxlength'], (name) => {
          return input?.hasAttribute(name);
        }),
        [false, false, false],
      );
    });
  });

  it.effect('names its submit after the saved key and a running verification, and locks while verifying', () => {
    return Effect.gen(function* () {
      const labels = [
        yield* submitLabelFor(IDLE_FORM),
        yield* submitLabelFor({
          ...IDLE_FORM,
          connected: true,
        }),
        yield* submitLabelFor({
          ...IDLE_FORM,
          busy: true,
          verifying: true,
        }),
        yield* submitLabelFor({
          ...IDLE_FORM,
          busy: true,
        }),
      ];

      const { container } = yield* ssr(ConnectionKeyForm, {
        ...IDLE_FORM,
        busy: true,
      });

      assert.deepStrictEqual(labels, ['Connect BFL', 'Update connection', 'Verifying…', 'Connect BFL']);
      assert.isTrue(container.querySelector<HTMLButtonElement>('#connect')?.disabled);
      assert.isTrue(container.querySelector('input')?.disabled);
    });
  });

  it.effect('shows the server’s rejection on the field, linked to its error', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(ConnectionKeyForm, {
        ...IDLE_FORM,
        rejection: Option.some('Enter a valid BFL key'),
      });

      const input = container.querySelector('#key');
      const error = container.querySelector('[role="alert"]');

      assert.strictEqual(input?.getAttribute('aria-invalid'), 'true');
      assert.strictEqual(error?.textContent, 'Enter a valid BFL key');
      assert.include(input?.getAttribute('aria-describedby') ?? '', error?.id ?? 'missing');
    });
  });

  it.effect('passes every accessibility check, with and without an error', () => {
    return Effect.gen(function* () {
      const idle = yield* ssr(ConnectionKeyForm, IDLE_FORM);

      const rejected = yield* ssr(ConnectionKeyForm, {
        ...IDLE_FORM,
        rejection: Option.some('Enter a valid BFL key'),
      });

      const violations = [...(yield* accessibilityViolations(idle.container)), ...(yield* accessibilityViolations(rejected.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
