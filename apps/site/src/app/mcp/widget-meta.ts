import { Schema } from 'effect';

/**
 * The URI of the widget resource, which the tools that show a card link to with `_meta.ui.resourceUri`. The host
 * caches a widget by this URI, so a breaking change of the widget's HTML, script or stylesheet publishes a new version
 * of it and updates every tool that links to it.
 */
export const WIDGET_RESOURCE_URI = 'ui://studio/widget-v1.html';

/**
 * The MIME type of an MCP Apps widget: HTML that the host renders in a sandboxed frame and speaks to over the MCP Apps
 * `postMessage` bridge.
 */
export const WIDGET_MIME_TYPE = 'text/html;profile=mcp-app';

/**
 * The origin the host gives the widget's frame (`_meta.ui.domain`): the Studio's own, as its Site URL
 * (`docs/sites-deployment.md`) and its plugin manifests name it.
 */
export const WIDGET_DOMAIN = 'https://flux-compose-studio.freecoast8.chatgpt.site';

/**
 * What a tool declares to link to the widget: the resource that shows its result.
 */
export const ToolWidgetMetaSchema = Schema.Struct({
  ui: Schema.Struct({
    resourceUri: Schema.String,
  }),
});

/**
 * What the widget resource declares about its frame: its origin, whether the host draws a border around it, and the
 * content security policy it runs under. The widget inlines its script and stylesheet and carries its pictures in the
 * tool result, so it connects to no origin and loads no resource from one.
 */
export const WidgetResourceMetaSchema = Schema.Struct({
  ui: Schema.Struct({
    csp: Schema.Struct({
      connectDomains: Schema.Array(Schema.String),
      resourceDomains: Schema.Array(Schema.String),
    }),
    domain: Schema.String,
    prefersBorder: Schema.Boolean,
  }),
});

/**
 * The metadata of a tool whose result the widget shows.
 */
export const TOOL_WIDGET_META = ToolWidgetMetaSchema.make({
  ui: {
    resourceUri: WIDGET_RESOURCE_URI,
  },
});

/**
 * The metadata of the widget resource, on its listing and on its contents.
 */
export const WIDGET_RESOURCE_META = WidgetResourceMetaSchema.make({
  ui: {
    csp: {
      connectDomains: [],
      resourceDomains: [],
    },
    domain: WIDGET_DOMAIN,
    prefersBorder: false,
  },
});
