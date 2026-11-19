import { describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Effect, Option, String } from 'effect';
import { expect } from 'vite-plus/test';

import { responseText } from '#tests/helpers/response-bodies.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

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
 * Nonce of the first script a page renders.
 */
const scriptNonce = (html: string) => {
  return String.match(/<script nonce="([^"]+)"/u)(html).pipe(
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};

/**
 * HTML of a Studio page, the library unless another path is given.
 */
const html = Effect.fn('html')(function* (fixture: Studio, path?: string) {
  const response = yield* fixture.get(path ?? '/generations');

  return yield* responseText(response);
});

describe('Private page response security', () => {
  it.effect('opens the generations gallery at the Studio root', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/');
      const page = yield* responseText(response);
      expect(page).toMatch(/id="grid"/u);
    });
  });

  it.effect('requires authentication at the Studio root', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/', { user: null })).status).toBe(401);
    });
  });

  it.effect('authorizes exactly the script nonce rendered into the gallery', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/generations');
      const page = yield* responseText(response);
      const nonce = scriptNonce(page);
      assertTrue(Option.isSome(nonce));
      expect(response.headers.get('content-security-policy')).toContain(`script-src 'nonce-${nonce.value}'`);
    });
  });

  it.effect('serves the gallery as a private HTML page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/generations')).headers.get('cache-control')).toBe('private, no-store');
    });
  });

  it.effect('requires sign-in for the gallery page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/generations', { user: null })).status).toBe(401);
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

  it.effect('does not serialize a saved connection key into page HTML', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;
      const page = yield* html(fixture, '/connect');
      expect(page).not.toContain(TEST_KEY);
    });
  });
});
