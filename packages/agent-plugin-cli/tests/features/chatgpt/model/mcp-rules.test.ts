import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkMcpServers } from '#src/features/chatgpt/model/mcp-rules.ts';
import { checkContent, checkServer, URL_OK, withAuth } from '#tests/helpers/chatgpt-mcp.ts';
import { codesOf, messagesOf } from '#tests/helpers/check-snapshot.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

describe('checkMcpServers', () => {
  it.effect('reads a manifest that is absent as one without servers', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({});
      const check = checkMcpServers(snapshot, 'mcp.json', 'package');

      assert.deepStrictEqual(codesOf(check.diagnostics), ['mcp_servers_missing']);
    });
  });

  it.effect('refuses a manifest that is no regular file', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({}, [{ path: 'mcp.json', type: 'symlink' }]);
      const check = checkMcpServers(snapshot, 'mcp.json', 'package');

      assert.deepStrictEqual(codesOf(check.diagnostics), ['plugin_mcp_path_not_file']);
    });
  });

  it.effect('refuses a manifest that is no UTF-8, no JSON or no object', () => {
    return Effect.gen(function* () {
      const binary = yield* checkContent(new Uint8Array([0xff, 0xfe, 0xfd]));
      const malformed = yield* checkContent('{ nope');
      const array = yield* checkContent([]);

      assert.deepStrictEqual(codesOf(binary.diagnostics), ['mcp_manifest_unreadable']);
      assert.deepStrictEqual(codesOf(malformed.diagnostics), ['mcp_manifest_json_malformed']);
      assert.deepStrictEqual(codesOf(array.diagnostics), ['mcp_manifest_wrong_type']);
      assert.isFalse(malformed.remote);
    });
  });

  it.effect('requires an mcpServers object', () => {
    return Effect.gen(function* () {
      const missing = yield* checkContent({});

      const wrong = yield* checkContent({
        mcpServers: [],
      });

      assert.deepStrictEqual(codesOf(missing.diagnostics), ['mcp_servers_missing']);
      assert.deepStrictEqual(codesOf(wrong.diagnostics), ['mcp_servers_wrong_type']);
      assert.deepStrictEqual(wrong.servers, []);
    });
  });

  it.effect('requires the MCP schema where $schema is given', () => {
    return Effect.gen(function* () {
      const wrong = yield* checkContent({
        $schema: 'https://example.com/x.json',
        mcpServers: {},
      });

      const right = yield* checkContent({
        $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
        mcpServers: {},
      });

      assert.deepStrictEqual(codesOf(wrong.diagnostics), ['mcp_schema_invalid']);
      assert.deepStrictEqual(right.diagnostics, []);
    });
  });

  it.effect('rejects blank names and servers that are no objects', () => {
    return Effect.gen(function* () {
      const check = yield* checkContent({
        mcpServers: {
          ' ': {
            url: URL_OK,
          },
          text: 'x',
        },
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['mcp_server_name_empty', 'mcp_server_wrong_type']);
      assert.deepStrictEqual(check.servers, [' ', 'text']);
    });
  });

  it.effect('accepts a local command and reports no remote server', () => {
    return Effect.gen(function* () {
      const check = yield* checkServer({
        command: 'node',
      });

      assert.deepStrictEqual(check.diagnostics, []);
      assert.isFalse(check.remote);
    });
  });

  it.effect('needs a url or a command', () => {
    return Effect.gen(function* () {
      const none = yield* checkServer({});

      const illTyped = yield* checkServer({
        command: 3,
      });

      assert.deepStrictEqual(codesOf(none.diagnostics), ['mcp_server_transport_missing']);
      assert.deepStrictEqual(codesOf(illTyped.diagnostics), ['mcp_server_transport_missing']);
    });
  });

  it.effect('requires an HTTPS URL without credentials', () => {
    return Effect.gen(function* () {
      const number = yield* checkServer({
        url: 3,
      });

      const http = yield* checkServer({
        url: 'http://mcp.example.com',
      });

      const credentials = yield* checkServer({
        url: 'https://user:secret@mcp.example.com',
      });

      assert.deepStrictEqual(codesOf(number.diagnostics), ['mcp_server_url_format']);
      assert.deepStrictEqual(codesOf(http.diagnostics), ['mcp_server_url_format']);
      assert.deepStrictEqual(codesOf(credentials.diagnostics), ['mcp_server_url_format']);
      assert.isTrue(http.remote);
    });
  });

  it.effect('needs no authentication settings for a package but a submission', () => {
    return Effect.gen(function* () {
      const packaged = yield* checkServer({
        url: URL_OK,
      });

      const submitted = yield* checkServer(
        {
          url: URL_OK,
        },
        'submission',
      );

      assert.deepStrictEqual(packaged.diagnostics, []);
      assert.isTrue(packaged.remote);
      assert.deepStrictEqual(codesOf(submitted.diagnostics), ['mcp_auth_incomplete']);
      assert.deepStrictEqual(messagesOf(submitted.diagnostics), ['MCP server main: extensions["com.openai"].auth is required; set its type to none for a server without authentication']);
    });
  });

  it.effect('accepts auth type none', () => {
    return Effect.gen(function* () {
      const check = yield* checkServer(
        withAuth({
          type: 'none',
        }),
        'submission',
      );

      assert.deepStrictEqual(check.diagnostics, []);
    });
  });

  it.effect('requires auth to be an object of a supported type', () => {
    return Effect.gen(function* () {
      const text = yield* checkServer(withAuth('none'));

      const apiKey = yield* checkServer(
        withAuth({
          type: 'apiKey',
        }),
      );

      assert.deepStrictEqual(messagesOf(text.diagnostics), ['MCP server main: auth must be an object']);
      assert.deepStrictEqual(messagesOf(apiKey.diagnostics), ['MCP server main: auth.type must be none, oauth or mixed; API keys are not supported']);
    });
  });
});
