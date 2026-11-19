import { describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Effect, Option, String } from 'effect';
import { expect } from 'vite-plus/test';

import { untrustedRedirect } from '#tests/helpers/bfl-api.ts';
import { isStored, storedText } from '#tests/helpers/bucket.ts';
import { respondWith } from '#tests/helpers/fetch-stub.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';
import { responseText } from '#tests/helpers/worker-requests.ts';
import { AuthenticationError } from '@/app/http/errors';
import { errorResponse } from '@/app/http/responses';
import { BflError, BflRequestFailed, CredentialConfigurationError, NotFoundError, OperationError, StorageConflictError } from '@/shared/model/errors';

/**
 * Storage key of the signed-in user's encrypted BFL key.
 */
const CREDENTIAL_KEY = 'users/alice/credential';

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

describe('HTTP authentication', () => {
  it.effect('rejects a tool request without a signed-in user', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.toolError('compose_create', {}, null)).message).toBe('Sign in to your private Studio to continue');
    });
  });

  it.effect('rejects access to another user’s draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      expect((yield* fixture.toolError('compose_read', { draft_id: draft.id }, 'bob')).message).toBe('Composition not found');
    });
  });
});

describe('BFL credentials', () => {
  it.effect('stores the key encrypted', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;
      expect(storedText(fixture.bucket, CREDENTIAL_KEY)).not.toContain(TEST_KEY);
    });
  });

  it.effect('reports a successfully saved connection', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;
      expect((yield* fixture.tool('compose_status')).connected).toBe(true);
    });
  });

  it.effect('keeps connection status scoped to the signed-in user', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;
      expect((yield* fixture.tool('compose_status', {}, 'bob')).connected).toBe(false);
    });
  });

  it.effect('does not persist credentials after a provider redirect', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      fixture.fetch.mockImplementation(respondWith(untrustedRedirect));
      const client = yield* fixture.rpc();
      yield* Effect.exit(client.Connect({ key: TEST_KEY }));
      expect(isStored(fixture.bucket, CREDENTIAL_KEY)).toBe(false);
    });
  });
});

describe('HTTP guard response compatibility', () => {
  it.effect('rejects other MCP methods, naming POST as the only one allowed', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/mcp', { requestOrigin: null });
      expect([response.status, response.headers.get('allow')]).toStrictEqual([405, 'POST']);
    });
  });

  it.effect('rejects MCP requests from browser origins', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/mcp')).status).toBe(403);
    });
  });

  it.effect('answers a download method rejection with the methods the route allows', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/download/draft/job');
      expect([response.status, response.headers.get('allow')]).toStrictEqual([405, 'GET, HEAD']);
    });
  });

  it.effect('rejects malformed download paths before accessing storage', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/download/draft')).status).toBe(404);
    });
  });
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
});

describe('HTTP failure classification', () => {
  it.each([
    { failure: AuthenticationError.make({ message: 'Sign in' }), status: 401 },
    { failure: NotFoundError.make({ message: 'Missing' }), status: 404 },
    { failure: StorageConflictError.make({ message: 'Conflict' }), status: 409 },
    { failure: BflError.make({ message: 'Provider unavailable', reason: BflRequestFailed.make() }), status: 502 },
    { failure: OperationError.make({ message: 'Storage unavailable' }), status: 503 },
    { failure: CredentialConfigurationError.make({ message: 'Configuration unavailable' }), status: 500 },
  ])('classifies $failure._tag as HTTP $status', ({ failure, status }) => {
    expect(errorResponse(failure).status).toBe(status);
  });
});
