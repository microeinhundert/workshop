import { Context, Effect, Layer } from 'effect';
import { McpSchema, McpServer } from 'effect/ai';

import { BrowserAssets } from '#src/app/http/frontend-assets.ts';
import { widgetHtml } from '#src/app/mcp/widget-html.ts';
import { WIDGET_MIME_TYPE, WIDGET_RESOURCE_META, WIDGET_RESOURCE_URI } from '#src/app/mcp/widget-meta.ts';

/**
 * Registers the widget as an MCP Apps resource: `resources/list` names it, and `resources/read` answers its HTML, built
 * from the deployed widget bundle, with the frame's content security policy and origin (`_meta.ui`) on both, as the
 * MCP Apps specification has hosts read them. The tools whose results it shows link to it by its URI
 * (`TOOL_WIDGET_META`).
 */
export const widgetResource = Layer.effectDiscard(
  Effect.gen(function* () {
    const browserAssets = yield* BrowserAssets;
    const mcpServer = yield* McpServer.McpServer;

    const contents = McpSchema.TextResourceContents.make({
      _meta: WIDGET_RESOURCE_META,
      mimeType: WIDGET_MIME_TYPE,
      text: widgetHtml(browserAssets.widget),
      uri: WIDGET_RESOURCE_URI,
    });

    yield* mcpServer.addResource({
      annotations: Context.empty(),
      handle: Effect.succeed(
        McpSchema.ReadResourceResult.make({
          contents: [contents],
        }),
      ),
      resource: McpSchema.Resource.make({
        _meta: WIDGET_RESOURCE_META,
        description: 'The card the Studio shows in the chat for a draft or a result.',
        mimeType: WIDGET_MIME_TYPE,
        name: 'studio-widget',
        title: 'Studio card',
        uri: WIDGET_RESOURCE_URI,
      }),
    });
  }),
);
