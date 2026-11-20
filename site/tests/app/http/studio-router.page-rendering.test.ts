import { describe, it } from '@effect/vitest';
import { Effect, Predicate } from 'effect';
import { expect, vi } from 'vite-plus/test';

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

describe('Server rendering on the Workers runtime', () => {
  it.effect('renders the connection page where foreign abort signals are rejected, as on workerd', () => {
    return Effect.gen(function* () {
      const listeners = rejectForeignSignals();
      const fixture = yield* studio();
      const response = yield* fixture.get('/connect');
      listeners.mockRestore();
      const text = yield* responseText(response);
      expect([response.status, text]).toStrictEqual([200, expect.stringContaining('A direct connection')]);
    });
  });
  it.effect('server-renders saved generations before browser hydration', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.completed;
      const page = yield* fixture.get('/generations');
      const text = yield* responseText(page);
      expect(text).toMatch(/Person composition/u);
    });
  });

  it.effect('serves a standards-mode HTML document', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const page = yield* fixture.get('/generations');
      const text = yield* responseText(page);
      expect(text).toMatch(/^<!doctype html>/iu);
    });
  });
});
