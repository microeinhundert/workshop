import { assert, it } from '@effect/vitest';
import { Effect } from 'effect';

import worker from '#src/app/site.ts';
import { client } from '#tests/helpers/client.ts';

it.effect('serves the assembled brief and protects the MCP endpoint', () => {
  return Effect.gen(function* () {
    const { fetch } = yield* client;
    const page = yield* fetch('/', {});

    const html = yield* Effect.promise(() => {
      return page.text();
    });

    assert.include(html, 'Dayroll');
    assert.notInclude(html, 'STYLESHEET');
    assert.notInclude(html, 'APPLICATION;');
    assert.strictEqual(
      (yield* fetch('/mcp', {
        method: 'POST',
      })).status,
      401,
    );
    assert.strictEqual((yield* fetch('/unknown', {})).status, 404);
  });
});

it.effect('discovers the tool contracts and returns the advertised contact sheet', () => {
  return Effect.gen(function* () {
    const { call } = yield* client;
    const discovery = yield* call('server/discover');
    assert.include(discovery, '2026-07-28');

    const initialization = yield* call('initialize', {
      protocolVersion: '2025-11-25',
    });

    assert.include(initialization, '2025-11-25');
    const ping = yield* call('ping');
    assert.include(ping, '"result":{}');
    const catalog = yield* call('tools/list');
    assert.include(catalog, 'dayroll_save');
    assert.include(catalog, 'dayroll_show');
    const uri = 'ui://dayroll/contact-sheet.html';
    const resources = yield* call('resources/list');
    assert.include(resources, uri);

    const sheet = yield* call('resources/read', {
      uri,
    });

    assert.include(sheet, 'Dayroll');

    const missing = yield* call('resources/read', {
      uri: 'missing',
    });

    assert.include(missing, '-32601');
  });
});

it.effect('distinguishes malformed requests, notifications and unknown operations', () => {
  return Effect.gen(function* () {
    const { call, fetch, tool } = yield* client;

    const response = yield* fetch('/mcp', {
      body: '{',
      headers: {
        'oai-authenticated-user-id': 'lee',
      },
      method: 'POST',
    });

    const malformed = yield* Effect.promise(() => {
      return response.text();
    });

    assert.include(malformed, '-32600');
    const notification = yield* call('notifications/initialized');
    assert.strictEqual(notification, '');
    const unknown = yield* call('unknown');
    assert.include(unknown, '-32601');
    const unknownTool = yield* tool('dayroll_unknown');
    assert.include(unknownTool, '-32601');
  });
});

it.effect('validates the visual payload before presenting links', () => {
  return Effect.gen(function* () {
    const { tool } = yield* client;

    const preview = {
      actions: ['Swap'],
      caption: 'Summer',
      title: 'Travel',
    };

    const item = {
      action: 'Lock shirt',
      name: 'Shirt',
    };

    const accepted = yield* tool('dayroll_show', {
      ...preview,
      items: [item],
    });

    assert.include(accepted, '"isError":false');

    const rejected = yield* tool('dayroll_show', {
      ...preview,
      items: [
        {
          ...item,
          link: 'file:///tmp',
        },
      ],
    });

    assert.include(rejected, '"isError":true');
  });
});

it.effect('preserves the request ID and hides database failures', () => {
  return Effect.gen(function* () {
    const { sqlite, tool } = yield* client;
    sqlite.exec('DROP TABLE profiles');
    const response = yield* tool('dayroll_profiles');
    assert.include(response, '-32603');
    assert.include(response, '"id":42');
    assert.notInclude(response, 'no such table');
  });
});

it.effect('returns a method error for missing tool names and matches an empty parameter list', () => {
  return Effect.gen(function* () {
    const { call, fetch } = yield* client;

    const request = yield* fetch('/mcp', {
      body: '{"method":"tools/call"}',
      headers: {
        'oai-authenticated-user-id': 'lee',
      },
      method: 'POST',
    });

    const response = yield* Effect.promise(() => {
      return request.text();
    });

    assert.include(response, '-32601');
    assert.include(response, '"id":null');

    const list = yield* call('tools/call', {
      name: 'dayroll_profiles',
    });

    assert.include(list, '"profiles":[]');
  });
});

it.effect('rejects primitive inputs and extra fields on profile listing', () => {
  return Effect.gen(function* () {
    const { tool } = yield* client;

    const primitive = yield* tool('dayroll_profiles', 'alice');

    const unexpected = yield* tool('dayroll_profiles', {
      owner: 'bob',
    });

    assert.include(primitive, '"isError":true');
    assert.include(unexpected, '"isError":true');
  });
});

it.effect('returns a client error for an already consumed body', () => {
  return Effect.gen(function* () {
    const { bindings } = yield* client;

    const request = new Request('https://example.org/mcp', {
      body: '{}',
      headers: {
        'oai-authenticated-user-id': 'lee',
      },
      method: 'POST',
    });

    yield* Effect.promise(() => {
      return request.text();
    });

    const response = yield* Effect.promise(() => {
      return worker.fetch(request, bindings);
    });

    assert.strictEqual(response.status, 400);
  });
});
