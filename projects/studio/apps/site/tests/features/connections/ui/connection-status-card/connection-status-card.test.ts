// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionStatusCard, type ConnectionStatusCardProps } from '#src/features/connections/ui/connection-status-card/connection-status-card.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * The card over a status that has not loaded yet, with no notice and nothing in flight.
 */
const LOADING: ConnectionStatusCardProps = {
  busy: false,
  notice: Option.none(),
  rejection: Option.none(),
  status: AsyncResult.initial(true),
};

/**
 * The card over a loaded status with a saved key.
 */
const CONNECTED: ConnectionStatusCardProps = {
  ...LOADING,
  status: AsyncResult.success({
    connected: true,
  }),
};

/**
 * The card for the given props, rendered on the server.
 */
const cardFor = Effect.fnUntraced(function* (props: ConnectionStatusCardProps) {
  return yield* renderedSendingView((h, sent) => {
    return ConnectionStatusCard(h, {
      onConnect: () => {
        return sent('connect');
      },
      onDisconnect: sent('disconnect'),
      props,
    });
  });
});

layer(TestHost.layer())('Connection status card', (it) => {
  it.effect('draws the card from the stand-in status, inert, while the status loads, and announces it', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor(LOADING);

      assert.strictEqual(card.querySelector('[aria-busy]')?.getAttribute('aria-busy'), 'true');
      assert.isTrue(card.querySelector('section')?.parentElement?.hasAttribute('inert'));
      assert.strictEqual(card.querySelector('#connection-state')?.textContent, 'Not connected');
      assert.include(card.textContent, 'Loading connection');
    });
  });

  it.effect('shows the loaded status, live', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor(CONNECTED);

      assert.isNull(card.querySelector('[aria-busy]'));
      assert.isNull(card.querySelector('[inert]'));
      assert.strictEqual(card.querySelector('#connection-state')?.textContent, 'Connected');
      assert.notInclude(card.textContent, 'Loading connection');
    });
  });

  it.effect('drops a removed notice while the loaded status holds a saved key', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor({
        ...CONNECTED,
        notice: Option.some({
          failed: false,
          message: REMOVED_NOTICE,
        }),
      });

      assert.strictEqual(card.querySelector('#connection-state')?.textContent, 'Connected');
      assert.notInclude(card.textContent, REMOVED_NOTICE);
    });
  });

  it.effect('shows the page’s notice over the status', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor({
        ...CONNECTED,
        notice: Option.some({
          failed: true,
          message: 'Enter a valid BFL key',
        }),
      });

      assert.strictEqual(card.querySelector('#status')?.textContent, 'Enter a valid BFL key');
    });
  });

  it.effect('shows why a status that never loaded failed, with the card live', () => {
    return Effect.gen(function* () {
      const card = yield* cardFor({
        ...LOADING,
        status: AsyncResult.fail(
          OperationError.make({
            message: 'Studio could not read the connection',
          }),
        ),
      });

      assert.strictEqual(card.querySelector('#status')?.textContent, 'Studio could not read the connection');
      assert.strictEqual(card.querySelector<HTMLElement>('#status')?.dataset.state, 'error');
      assert.isNull(card.querySelector('[inert]'));
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* cardFor(LOADING);
      const loaded = yield* cardFor(CONNECTED);

      const violations = [...(yield* accessibilityViolations(loading)), ...(yield* accessibilityViolations(loaded))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
