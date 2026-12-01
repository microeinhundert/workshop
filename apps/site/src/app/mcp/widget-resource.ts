import { Context, Effect, Layer } from 'effect';
import { McpSchema, McpServer } from 'effect/ai';

import { BrowserAssets, type FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { widgetHtml } from '#src/app/mcp/widget-html.ts';
import { WIDGET_LISTING_META, WIDGET_MIME_TYPE, WIDGET_RESOURCE_URI, widgetContentsMeta, widgetOrigin } from '#src/app/mcp/widget-meta.ts';

/**
 * Reads the widget: its HTML, which carries the origin the widget opens links on, with the frame's policy and that
 * origin, from the request's `STUDIO_ORIGIN` setting. A setting that is no https origin fails the read with an internal
 * error that names it.
 */
const readWidget = (widget: FrontendAssets['widget']) => {
  return widgetOrigin.pipe(
    Effect.mapBoth({
      onFailure: (error) => {
        return McpSchema.InternalError.make({
          message: `The STUDIO_ORIGIN setting is unusable: ${error.message}`,
        });
      },
      onSuccess: (origin) => {
        return McpSchema.ReadResourceResult.make({
          contents: [
            McpSchema.TextResourceContents.make({
              _meta: widgetContentsMeta(origin),
              mimeType: WIDGET_MIME_TYPE,
              text: widgetHtml(widget, origin),
              uri: WIDGET_RESOURCE_URI,
            }),
          ],
        });
      },
    }),
  );
};

/**
 * Registers the widget as an MCP Apps resource: `resources/list` names it with the frame's content security policy, and
 * `resources/read` answers its HTML, built from the deployed widget bundle, with that policy and the frame's origin
 * (`_meta.ui`), as the MCP Apps specification has hosts read them. The origin is read per request, since the
 * registration is built before any request brings the Worker's settings. The tools whose results it shows link to it by
 * its URI (`TOOL_WIDGET_META`).
 */
export const widgetResource = Layer.effectDiscard(
  Effect.gen(function* () {
    const browserAssets = yield* BrowserAssets;
    const mcpServer = yield* McpServer.McpServer;

    yield* mcpServer.addResource({
      annotations: Context.empty(),
      handle: readWidget(browserAssets.widget),
      resource: McpSchema.Resource.make({
        _meta: WIDGET_LISTING_META,
        description: 'The card the Studio shows in the chat for a draft or a result.',
        mimeType: WIDGET_MIME_TYPE,
        name: 'studio-widget',
        title: 'Studio card',
        uri: WIDGET_RESOURCE_URI,
      }),
    });
  }),
);
