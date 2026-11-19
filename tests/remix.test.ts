import { describe, it } from '@effect/vitest';
import { Effect, Option, Predicate, String } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { deletionPath, generationPath, ORIGIN, type WireRef } from './helpers/addresses.ts';
import { type Studio, studio } from './helpers/studio.ts';
import { type RequestOptions, responseText } from './helpers/transport.ts';

/**
 * Origin of a site that must not be able to drive Studio forms.
 */
const UNTRUSTED_ORIGIN = 'https://untrusted.example';

/**
 * Whether a redirect target stays on the Studio origin.
 */
const isSameSite = (location: null | string) => {
  if (location === null || String.isEmpty(location)) {
    return true;
  }

  return new URL(location, ORIGIN).origin === ORIGIN;
};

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
 * Completes a generation, then submits its native deletion form with the given request options.
 */
const deletionAttempt = Effect.fn('deletionAttempt')(function* (options: RequestOptions = {}) {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.completed;
  const response = yield* fixture.request(deletionPath(ref), { body: new URLSearchParams(), ...options });

  return { draft, fixture, ref, response };
});

/**
 * Whether a generation still has an available result.
 */
const isAvailable = Effect.fn('isAvailable')(function* (fixture: Studio, ref: WireRef) {
  return (yield* fixture.tool('compose_result', ref)).result.available;
});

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
      expect([response.status, text]).toStrictEqual([200, expect.stringContaining('connection-page')]);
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

  it.effect('rejects a cross-origin deletion form', () => {
    return Effect.gen(function* () {
      const { response } = yield* deletionAttempt({ requestOrigin: UNTRUSTED_ORIGIN });
      expect(response.status).toBe(403);
    });
  });

  it.effect('preserves a generation after a cross-origin deletion attempt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletionAttempt({ requestOrigin: UNTRUSTED_ORIGIN });
      const available = yield* isAvailable(fixture, ref);
      expect(available).toBe(true);
    });
  });

  it.effect('requires authentication for a deletion form', () => {
    return Effect.gen(function* () {
      const { response } = yield* deletionAttempt({ user: null });
      expect(response.status).not.toBe(200);
    });
  });

  it.effect('does not delete another owner’s generation through a form', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletionAttempt({ user: 'bob' });
      const available = yield* isAvailable(fixture, ref);
      expect(available).toBe(true);
    });
  });

  it.effect('never mutates a generation through GET', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.get(deletionPath(ref));
      const available = yield* isAvailable(fixture, ref);
      expect(available).toBe(true);
    });
  });

  it.effect('deletes the selected generation through its native form action', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletionAttempt({ body: new URLSearchParams({ returnTo: '/generations' }) });
      expect((yield* fixture.toolError('compose_result', ref)).message).toBe('Generation deleted');
    });
  });

  it.effect('preserves the draft when a native form deletes a generation', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* deletionAttempt({ body: new URLSearchParams({ returnTo: '/generations' }) });
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).id).toBe(draft.id);
    });
  });

  it.effect('returns to the parent group after deleting one of its images', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      const group = yield* fixture.tool('compose_generate_bulk', { ...ref, count: 2 });
      const returnTo = generationPath('batches', ref);
      const response = yield* fixture.request(deletionPath(group.items[0]), { body: new URLSearchParams({ returnTo }) });
      expect(response.headers.get('location')).toBe(returnTo);
    });
  });

  it.effect('does not allow a deletion return URL to redirect to another site', () => {
    return Effect.gen(function* () {
      const { response } = yield* deletionAttempt({ body: new URLSearchParams({ returnTo: `${UNTRUSTED_ORIGIN}/` }) });
      expect(isSameSite(response.headers.get('location'))).toBe(true);
    });
  });

  it.effect('does not submit queued paid work from the group polling action', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      yield* fixture.tool('compose_generate_bulk', { ...ref, count: 4 });
      const submitted = (yield* fixture.submissions).length;
      yield* fixture.request(generationPath('batches', ref), { body: new URLSearchParams({ poll_cursor: '0' }) });
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(submitted);
    });
  });
});
