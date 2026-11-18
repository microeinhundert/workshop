import { Option, Predicate, String } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { deletionPath, generationPath, ORIGIN, type WireRef } from './helpers/addresses.ts';
import { type Studio, studio } from './helpers/studio.ts';
import type { RequestOptions } from './helpers/transport.ts';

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
const deletionAttempt = async (options: RequestOptions = {}) => {
  const fixture = studio();
  const { draft, ref } = await fixture.completed();
  const response = await fixture.request(deletionPath(ref), { body: new URLSearchParams(), ...options });

  return { draft, fixture, ref, response };
};

/**
 * Whether a generation still has an available result.
 */
const isAvailable = async (fixture: Studio, ref: WireRef) => {
  return (await fixture.tool('compose_result', ref)).result.available;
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
  it('renders the connection page without registering listeners on the server-rendering signal', async () => {
    const listeners = rejectForeignSignals();
    const response = await studio().get('/connect');
    listeners.mockRestore();
    expect([response.status, await response.text()]).toStrictEqual([200, expect.stringContaining('connection-page')]);
  });
});

describe('Remix page and action boundaries', () => {
  it('server-renders saved generations before browser hydration', async () => {
    const fixture = studio();
    await fixture.completed();
    await expect((await fixture.get('/generations')).text()).resolves.toMatch(/Person composition/u);
  });

  it('serves a standards-mode HTML document', async () => {
    await expect((await studio().get('/generations')).text()).resolves.toMatch(/^<!doctype html>/iu);
  });

  it('shares its CSP nonce between scripts and styles for frame navigation', async () => {
    const policy = (await studio().get('/generations')).headers.get('content-security-policy');
    const script = nonceOf(policy, 'script-src');
    expect(Option.isSome(script)).toBe(true);
    expect(nonceOf(policy, 'style-src')).toStrictEqual(script);
  });

  it('rejects a cross-origin deletion form', async () => {
    const { response } = await deletionAttempt({ requestOrigin: UNTRUSTED_ORIGIN });
    expect(response.status).toBe(403);
  });

  it('preserves a generation after a cross-origin deletion attempt', async () => {
    const { fixture, ref } = await deletionAttempt({ requestOrigin: UNTRUSTED_ORIGIN });
    await expect(isAvailable(fixture, ref)).resolves.toBe(true);
  });

  it('requires authentication for a deletion form', async () => {
    const { response } = await deletionAttempt({ user: null });
    expect(response.status).not.toBe(200);
  });

  it('does not delete another owner’s generation through a form', async () => {
    const { fixture, ref } = await deletionAttempt({ user: 'bob' });
    await expect(isAvailable(fixture, ref)).resolves.toBe(true);
  });

  it('never mutates a generation through GET', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.get(deletionPath(ref));
    await expect(isAvailable(fixture, ref)).resolves.toBe(true);
  });

  it('deletes the selected generation through its native form action', async () => {
    const { fixture, ref } = await deletionAttempt({ body: new URLSearchParams({ returnTo: '/generations' }) });
    expect((await fixture.api('compose_result', ref)).status).toBe(404);
  });

  it('preserves the draft when a native form deletes a generation', async () => {
    const { draft, fixture } = await deletionAttempt({ body: new URLSearchParams({ returnTo: '/generations' }) });
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).id).toBe(draft.id);
  });

  it('returns to the parent group after deleting one of its images', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    const group = await fixture.tool('compose_generate_bulk', { ...ref, count: 2 });
    const returnTo = generationPath('batches', ref);
    const response = await fixture.request(deletionPath(group.items[0]), { body: new URLSearchParams({ returnTo }) });
    expect(response.headers.get('location')).toBe(returnTo);
  });

  it('does not allow a deletion return URL to redirect to another site', async () => {
    const { response } = await deletionAttempt({ body: new URLSearchParams({ returnTo: `${UNTRUSTED_ORIGIN}/` }) });
    expect(isSameSite(response.headers.get('location'))).toBe(true);
  });

  it('does not submit queued paid work from the group polling action', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    await fixture.tool('compose_generate_bulk', { ...ref, count: 4 });
    const submitted = fixture.submissions().length;
    await fixture.request(generationPath('batches', ref), { body: new URLSearchParams({ poll_cursor: '0' }) });
    expect(fixture.submissions()).toHaveLength(submitted);
  });
});
