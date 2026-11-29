// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Form } from '@studio/ui/shared/ui/form/form.ts';
import { Array, Effect, Function } from 'effect';

import { ConnectionKeyField } from '#src/features/connections/ui/connection-key-field/connection-key-field.ts';

/**
 * The key field, locked or not, in the Studio's form.
 */
const field = (isDisabled: boolean) => {
  return renderedView((h) => {
    return Form(h, {
      onSubmit: Function.constUndefined,
      view: (form) => {
        return form.root(h.form).children(
          ...ConnectionKeyField(h, {
            props: {
              isDisabled,
            },
          }),
        );
      },
    });
  });
};

layer(TestHost.layer())('Connection key field', (it) => {
  it.effect('is a required password field named key, labelled and described by how the key is kept', () => {
    return Effect.gen(function* () {
      const view = yield* field(false);

      const input = view.querySelector('label > input');

      const attributes = Array.map(['id', 'name', 'type', 'required', 'autocomplete', 'minlength', 'maxlength', 'aria-describedby', 'disabled'], (name) => {
        return input?.getAttribute(name);
      });

      assert.deepStrictEqual(attributes, ['key', 'key', 'password', '', 'off', '8', '4096', 'key-help', null]);
      assert.strictEqual(view.querySelector('label > span')?.textContent, 'API key');
      assert.strictEqual(view.querySelector('#key-help')?.textContent, 'Encrypted on the server. Never shared in your conversation.');
    });
  });

  it.effect('is locked while a change is in flight', () => {
    return Effect.gen(function* () {
      const view = yield* field(true);

      assert.isTrue(view.querySelector('input')?.disabled);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* field(false);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
