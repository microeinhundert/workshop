// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Option } from 'effect';

import { CONNECTED_NOTICE, type ConnectionView } from '#src/features/connections/model/connection-view.ts';
import { ConnectionCard } from '#src/features/connections/ui/connection-card/connection-card.ts';

import chip from '@microeinhundert/studio-ui/shared/ui/chip/chip.module.css';

/**
 * A page without a saved key and nothing in flight.
 */
const IDLE: ConnectionView = {
  busy: false,
  connected: false,
  failed: false,
  message: '',
};

/**
 * The card for the given page, rendered on the server.
 */
const cardFor = Effect.fnUntraced(function* (view: ConnectionView) {
  return yield* renderedSendingView((h, sent) => {
    return ConnectionCard(h, {
      onConnect: () => {
        return sent('connect');
      },
      onDisconnect: sent('disconnect'),
      props: {
        rejection: Option.none(),
        view,
      },
    });
  });
});

layer(TestHost.layer())('Connection card', (it) => {
  it.effect('names BFL, shows no saved key and offers only the key form', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor(IDLE);

      assert.strictEqual(card.querySelector('section')?.getAttribute('aria-labelledby'), 'connection-title');
      assert.strictEqual(card.querySelector('#connection-title')?.textContent, 'Black Forest Labs');
      assert.strictEqual(card.querySelector('#connection-state')?.textContent, 'Not connected');
      assert.isNull(card.querySelector(`#connection-state .${chip.dot}`));
      assert.isNotNull(card.querySelector('#connection-form'));
      assert.isNull(card.querySelector('#disconnect-row'));
    });
  });

  it.effect('shows the saved key with the option to remove it and its confirmation', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor({
        ...IDLE,
        connected: true,
        message: CONNECTED_NOTICE,
      });

      const status = card.querySelector<HTMLElement>('output#status');

      assert.strictEqual(card.querySelector('#connection-state')?.textContent, 'Connected');
      assert.isNotNull(card.querySelector(`#connection-state .${chip.dot}`));
      assert.isNotNull(card.querySelector('#disconnect-row'));
      assert.strictEqual(status?.textContent, CONNECTED_NOTICE);
      assert.strictEqual(status?.dataset.state, 'success');
    });
  });

  it.effect('marks a failed notice as an error', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor({
        ...IDLE,
        failed: true,
        message: 'Enter a valid BFL key',
      });

      assert.strictEqual(card.querySelector<HTMLElement>('#status')?.dataset.state, 'error');
    });
  });

  it.effect('passes every accessibility check, with and without a saved key', () => {
    return Effect.gen(function* () {
      const idle = yield* cardFor(IDLE);

      const connected = yield* cardFor({
        ...IDLE,
        connected: true,
      });

      const violations = [...(yield* accessibilityViolations(idle)), ...(yield* accessibilityViolations(connected))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
