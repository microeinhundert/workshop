import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { WIDGET_LISTING_META, widgetContentsMeta } from '#src/app/mcp/widget-meta.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { decodeReplyResult } from '#tests/helpers/mcp-replies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * JSON-RPC parameters of a call to a tool the Studio does not publish.
 */
const UNKNOWN_TOOL_CALL = {
  arguments: {},
  name: 'compose_unknown',
};

/**
 * The reply to reading a resource that holds text.
 */
const TextResourceReply = Schema.Struct({
  contents: Schema.Array(McpSchema.TextResourceContents),
});

describe('MCP transport', () => {
  it.effect('exposes the tool list through JSON-RPC', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('tools/list');

      const { tools } = yield* decodeReplyResult(reply, McpSchema.ListToolsResult);
      assert.isNotEmpty(tools);
    });
  });

  it.effect('lists the widget resource with its MIME type and content security policy', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('resources/list');

      const { resources } = yield* decodeReplyResult(reply, McpSchema.ListResourcesResult);
      assert.deepStrictEqual(
        Array.map(resources, ({ _meta, mimeType, uri }) => {
          return {
            _meta,
            mimeType,
            uri,
          };
        }),
        [
          {
            _meta: WIDGET_LISTING_META,
            mimeType: 'text/html;profile=mcp-app',
            uri: 'ui://studio/widget-v6.html',
          },
        ],
      );
    });
  });

  it.effect('reads the widget as an HTML document with the widget bundle inlined, and its policy and origin', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('resources/read', {
        uri: 'ui://studio/widget-v6.html',
      });

      const { contents } = yield* decodeReplyResult(reply, TextResourceReply);
      assert.deepStrictEqual(
        Array.map(contents, ({ _meta, mimeType, uri }) => {
          return {
            _meta,
            mimeType,
            uri,
          };
        }),
        [
          {
            _meta: widgetContentsMeta(STUDIO_ORIGIN),
            mimeType: 'text/html;profile=mcp-app',
            uri: 'ui://studio/widget-v6.html',
          },
        ],
      );
      assert.match(contents[0]?.text ?? '', /<div id="app"><\/div><script type="module">.+<\/script>/su);
    });
  });

  it.effect('reads the widget with the origin the STUDIO_ORIGIN setting names', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        bindings: {
          STUDIO_ORIGIN: 'https://studio.example.org',
        },
      });

      const reply = yield* fixture.mcp('resources/read', {
        uri: 'ui://studio/widget-v6.html',
      });

      const { contents } = yield* decodeReplyResult(reply, TextResourceReply);
      assert.deepStrictEqual(
        Array.map(contents, ({ _meta }) => {
          return _meta;
        }),
        [widgetContentsMeta('https://studio.example.org')],
      );
      assert.include(contents[0]?.text ?? '', '<meta content="https://studio.example.org" name="studio-origin" />');
    });
  });

  it.effect('refuses to read the widget for a STUDIO_ORIGIN that is no https origin', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        bindings: {
          STUDIO_ORIGIN: 'http://studio.example.org/path',
        },
      });

      const reply = yield* fixture.mcp('resources/read', {
        uri: 'ui://studio/widget-v6.html',
      });

      const error = yield* Effect.fromNullishOr(reply.error);
      assert.match(error.message, /STUDIO_ORIGIN/u);
    });
  });

  it.effect('rejects calls to a tool it does not publish', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('tools/call', UNKNOWN_TOOL_CALL);

      const error = yield* Effect.fromNullishOr(reply.error);
      assert.match(error.message, /not found/u);
    });
  });

  it.effect('does not make network requests for a tool it does not publish', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.mcp('tools/call', UNKNOWN_TOOL_CALL);

      assert.lengthOf(fixture.requests(''), 0);
    });
  });
});
