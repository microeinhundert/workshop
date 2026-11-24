import { assert, describe, it, vi } from '@effect/vitest';
import { Effect, Predicate } from 'effect';

import { viewUrl } from '#tests/helpers/addresses.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Makes `addEventListener` reject a `signal` option that is not a real AbortSignal by its brand, as workerd's native
 * EventTarget does; Node accepts look-alikes such as the server-rendering signal stub. Listeners are only
 * checked, not registered, because server rendering never dispatches events.
 */
const rejectForeignSignals = () => {
  return vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation((_type, _listener, options) => {
    const signal = Predicate.hasProperty(options, 'signal') ? options.signal : undefined;

    if (Predicate.isNotUndefined(signal) && Object.prototype.toString.call(signal) !== '[object AbortSignal]') {
      throw new TypeError("Incorrect type for the 'signal' field on 'AddEventListenerOptions'");
    }
  });
};

/**
 * Requests a Studio page while foreign abort signals are rejected, restoring the native listener afterwards.
 */
const getAsOnWorkerd = (path: string) => {
  return Effect.acquireUseRelease(
    Effect.sync(rejectForeignSignals),
    () => {
      return Effect.flatMap(studio(), (fixture) => {
        return fixture.get(path);
      });
    },
    (listeners) => {
      return Effect.sync(() => {
        listeners.mockRestore();
      });
    },
  );
};

describe('Server rendering on the Workers runtime', () => {
  it.effect('renders the connection page where foreign abort signals are rejected, as on workerd', () => {
    return Effect.gen(function* () {
      const response = yield* getAsOnWorkerd('/connect');

      const text = yield* responseText(response);
      assert.strictEqual(response.status, 200);
      assert.include(text, '<h2 id="connection-title">Black Forest Labs</h2>');
    });
  });

  it.effect('server-renders saved generations before browser hydration', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;

      const page = yield* fixture.get('/generations');

      const text = yield* responseText(page);
      assert.include(text, `href="${viewUrl(generation.ref)}"`);
    });
  });

  it.effect('serves a standards-mode HTML document', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const page = yield* fixture.get('/generations');

      const text = yield* responseText(page);
      assert.match(text, /^<!doctype html>/iu);
    });
  });
});
