import { NodeHttpClient } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Effect, Layer, String } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';

import { StorybookAtWork, storybookAtWorkLayer } from '#tests/helpers/storybook-at-work.ts';

/**
 * Asks the server for agents for the list of the parts, with the headers of whoever asks.
 */
const askParts = Effect.fn('askParts')(function* (
  headers: {
    readonly [key: string]: string;
  } = {},
) {
  const { address } = yield* StorybookAtWork;

  const request = yield* HttpClientRequest.post(`${address}mcp`).pipe(
    HttpClientRequest.accept('application/json, text/event-stream'),
    HttpClientRequest.setHeaders(headers),
    HttpClientRequest.bodyJson({
      id: 1,
      jsonrpc: '2.0',
      method: 'tools/call',
      params: {
        arguments: {},
        name: 'docs-list',
      },
    }),
  );

  const response = yield* HttpClient.execute(request);

  const text = yield* response.text;

  return {
    status: response.status,
    text,
  };
});

/**
 * Requests that come from a web page, or over a name that only seems to be this machine's.
 */
const STRANGERS: readonly {
  readonly headers: {
    readonly [key: string]: string;
  };
  readonly name: string;
}[] = [
  {
    headers: {
      origin: 'https://elsewhere.example',
    },
    name: 'a page from elsewhere',
  },
  {
    headers: {
      origin: 'http://localhost:3000',
    },
    name: 'a page another program of this machine serves',
  },
  {
    headers: {
      origin: 'null',
    },
    name: 'a page without an origin of its own',
  },
  {
    headers: {
      host: 'elsewhere.example',
    },
    name: 'a name from elsewhere that leads to this machine',
  },
];

// The live clock, so that the limit of the start runs out.
layer(Layer.merge(storybookAtWorkLayer, NodeHttpClient.layerNodeHttp), {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('The server for agents of a Storybook at work', (it) => {
  it.effect(
    'is reached over this machine’s own address, and lists the parts',
    () => {
      return Effect.gen(function* () {
        const { address } = yield* StorybookAtWork;
        const { status, text } = yield* askParts();

        assert.isTrue(String.startsWith(address, 'http://127.0.0.1:'));
        assert.strictEqual(status, 200);
        assert.include(text, 'plain-note');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect.each(STRANGERS)(
    'refuses $name',
    ({ headers }) => {
      return Effect.gen(function* () {
        const { status, text } = yield* askParts(headers);

        assert.strictEqual(status, 403);
        assert.notInclude(text, 'plain-note');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
