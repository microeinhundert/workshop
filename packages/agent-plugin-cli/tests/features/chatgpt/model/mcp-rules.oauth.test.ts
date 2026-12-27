import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkServer, ENDPOINTS, withAuth } from '#tests/helpers/chatgpt-mcp.ts';
import { messagesOf } from '#tests/helpers/check-snapshot.ts';

describe('checkMcpServers OAuth', () => {
  it.effect('requires OAuth endpoints and a client', () => {
    return Effect.gen(function* () {
      const check = yield* checkServer(
        withAuth({
          authorizationUrl: 'http://auth.example.com',
          type: 'oauth',
        }),
      );

      assert.deepStrictEqual(messagesOf(check.diagnostics), ['MCP server main: authorizationUrl must be an HTTPS URL', 'MCP server main: tokenUrl is required', 'MCP server main: client.mode must be dcr, provided or cimd']);
    });
  });

  it.effect('accepts OAuth and mixed with a dynamically registered client', () => {
    return Effect.gen(function* () {
      const auth = {
        ...ENDPOINTS,
        client: {
          mode: 'dcr',
        },
        registrationUrl: 'https://auth.example.com/register',
      };

      const oauth = yield* checkServer(
        withAuth({
          ...auth,
          type: 'oauth',
        }),
        'submission',
      );

      const mixed = yield* checkServer(
        withAuth({
          ...auth,
          type: 'mixed',
        }),
        'submission',
      );

      assert.deepStrictEqual(oauth.diagnostics, []);
      assert.deepStrictEqual(mixed.diagnostics, []);
    });
  });

  it.effect('requires a registration URL for dcr', () => {
    return Effect.gen(function* () {
      const check = yield* checkServer(
        withAuth({
          ...ENDPOINTS,
          client: {
            mode: 'dcr',
          },
          type: 'oauth',
        }),
      );

      assert.deepStrictEqual(messagesOf(check.diagnostics), ['MCP server main: registrationUrl is required']);
    });
  });

  it.effect('requires a client id for a provided client and nothing for cimd', () => {
    return Effect.gen(function* () {
      const missing = yield* checkServer(
        withAuth({
          ...ENDPOINTS,
          client: {
            mode: 'provided',
          },
          type: 'oauth',
        }),
      );

      const given = yield* checkServer(
        withAuth({
          ...ENDPOINTS,
          client: {
            clientId: 'abc',
            mode: 'provided',
          },
          type: 'oauth',
        }),
      );

      const cimd = yield* checkServer(
        withAuth({
          ...ENDPOINTS,
          client: {
            mode: 'cimd',
          },
          type: 'oauth',
        }),
      );

      assert.deepStrictEqual(messagesOf(missing.diagnostics), ['MCP server main: client.clientId is required for client.mode provided']);
      assert.deepStrictEqual(given.diagnostics, []);
      assert.deepStrictEqual(cimd.diagnostics, []);
    });
  });

  it.effect('refuses a client secret in the plugin', () => {
    return Effect.gen(function* () {
      const check = yield* checkServer(
        withAuth({
          ...ENDPOINTS,
          client: {
            clientSecret: 'shh',
            mode: 'provided',
          },
          type: 'oauth',
        }),
      );

      assert.deepStrictEqual(messagesOf(check.diagnostics), ['MCP server main: client.clientSecret must not be in the plugin; enter the secret in the dashboard']);
    });
  });
});
