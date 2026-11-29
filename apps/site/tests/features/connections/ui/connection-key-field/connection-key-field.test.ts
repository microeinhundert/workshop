// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, Redacted } from 'effect';

import { ConnectionKeyField, type ConnectionKeyFieldProps } from '#src/features/connections/ui/connection-key-field/connection-key-field.ts';
import { submissionHost } from '#tests/helpers/submission-host.ts';

/**
 * A field nobody typed in, not locked and not judged.
 */
const IDLE: ConnectionKeyFieldProps = {
  busy: false,
  key: Redacted.make(''),
  state: {
    filled: false,
  },
};

/**
 * The key field with the given props, rendered on the server.
 */
const field = Effect.fnUntraced(function* (props: ConnectionKeyFieldProps) {
  const { container } = yield* ssr(
    submissionHost((h, sent) => {
      return ConnectionKeyField(h, {
        onEnter: () => {
          return sent('typed');
        },
        props,
      });
    }),
    {},
  );

  return container;
});

layer(TestHost.layer())('Connection key field', (it) => {
  it.effect('is a password field named key, labelled and described by how the key is kept', () => {
    return Effect.gen(function* () {
      const view = yield* field(IDLE);

      const input = view.querySelector('input');

      const attributes = Array.map(['id', 'name', 'type', 'autocomplete', 'disabled', 'aria-invalid'], (name) => {
        return input?.getAttribute(name);
      });

      assert.deepStrictEqual(attributes, ['key', 'key', 'password', 'off', null, null]);
      assert.strictEqual(view.querySelector('label')?.textContent, 'API key');
      assert.strictEqual(view.querySelector('p')?.textContent, 'Encrypted on the server. Never shared in your conversation.');
      assert.include(input?.getAttribute('aria-describedby') ?? '', view.querySelector('p')?.id ?? 'missing');
    });
  });

  it.effect('shows the key it holds', () => {
    return Effect.gen(function* () {
      const view = yield* field({
        ...IDLE,
        key: Redacted.make('bfl-test-private-key'),
      });

      assert.strictEqual(view.querySelector('input')?.value, 'bfl-test-private-key');
    });
  });

  it.effect('marks itself invalid and shows its error as an alert', () => {
    return Effect.gen(function* () {
      const view = yield* field({
        ...IDLE,
        state: {
          error: 'Enter a valid BFL API key.',
          filled: false,
          invalid: true,
        },
      });

      assert.strictEqual(view.querySelector('input')?.getAttribute('aria-invalid'), 'true');
      assert.strictEqual(view.querySelector('[role="alert"]')?.textContent, 'Enter a valid BFL API key.');
    });
  });

  it.effect('is locked while a change is in flight', () => {
    return Effect.gen(function* () {
      const view = yield* field({
        ...IDLE,
        busy: true,
      });

      assert.isTrue(view.querySelector('input')?.disabled);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* field(IDLE);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
