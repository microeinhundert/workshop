import { describe, it } from '@effect/vitest';
import { Effect, Option, Predicate, String } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';
import { responseText } from '#tests/helpers/worker-requests.ts';

/**
 * Origin of a site that must not be able to drive Studio forms.
 */
const UNTRUSTED_ORIGIN = 'https://untrusted.example';

/**
 * Nonce a CSP directive authorizes; a missing policy authorizes none.
 */
const nonceOf = (policy: null | string, directive: string): Option.Option<string> => {
  if (policy === null) {
    return Option.none();
  }

  return String.match(new RegExp(`${directive}[^;]*'nonce-([^']+)'`, 'u'))(policy).pipe(
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};

/**
 * Makes `addEventListener` reject a `signal` option that is not a real AbortSignal, as workerd's native
 * EventTarget does; Node accepts look-alikes such as the server-rendering signal stub. Listeners are only
 * checked, not registered, because server rendering never dispatches events.
 */
const rejectForeignSignals = () => {
  return vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation((_type, _listener, options) => {
    const signal = Predicate.hasProperty(options, 'signal') ? options.signal : undefined;

    if (Predicate.isNotUndefined(signal) && !(signal instanceof AbortSignal)) {
      throw new TypeError("Incorrect type for the 'signal' field on 'AddEventListenerOptions'");
    }
  });
};

describe('Server rendering on the Workers runtime', () => {
  it.effect('renders the connection page without registering listeners on the server-rendering signal', () => {
    return Effect.gen(function* () {
      const listeners = rejectForeignSignals();
      const fixture = yield* studio();
      const response = yield* fixture.get('/connect');
      listeners.mockRestore();
      const text = yield* responseText(response);
      expect([response.status, text]).toStrictEqual([200, expect.stringContaining('A direct connection')]);
    });
  });
});

describe('Remix page and action boundaries', () => {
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

  it.effect('shares its CSP nonce between scripts and styles for frame navigation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const policy = (yield* fixture.get('/generations')).headers.get('content-security-policy');
      const script = nonceOf(policy, 'script-src');
      expect(Option.isSome(script)).toBe(true);
      expect(nonceOf(policy, 'style-src')).toStrictEqual(script);
    });
  });

  it.effect('rejects a cross-origin connection form', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: TEST_KEY }), requestOrigin: UNTRUSTED_ORIGIN });
      expect(response.status).toBe(403);
    });
  });
});
