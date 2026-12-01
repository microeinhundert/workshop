import { Config, Schema } from 'effect';

import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';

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
 * What a tool declares to link to the widget: the resource that shows its result.
 */
export const ToolWidgetMetaSchema = Schema.Struct({
  ui: Schema.Struct({
    resourceUri: Schema.String,
  }),
});

/**
 * What the widget resource declares about its frame: its origin (on the contents only), whether the host draws a border around it, and the
 * content security policy it runs under. The widget inlines its script and stylesheet and carries its pictures in the
 * tool result, so it connects to no origin and loads no resource from one.
 */
export const WidgetResourceMetaSchema = Schema.Struct({
  ui: Schema.Struct({
    csp: Schema.Struct({
      connectDomains: Schema.Array(Schema.String),
      resourceDomains: Schema.Array(Schema.String),
    }),
    domain: Schema.optionalKey(Schema.String),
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
 * The name of the setting that holds the origin the widget's frame runs on.
 */
const WIDGET_ORIGIN_SETTING = 'STUDIO_ORIGIN';

/**
 * An origin the widget's frame can run on: an https URL with a host and nothing after it.
 */
const OriginSchema = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/?#@]+$/u));

/**
 * The origin the widget's frame runs on, from the Worker's settings (`STUDIO_ORIGIN`, `docs/sites-deployment.md`):
 * another installation of the Site sets it to its own URL. An unset setting is the deployed Site's URL (`STUDIO_ORIGIN`
 * of `shared/model/studio-origin.ts`), and a value that is no https origin fails the read.
 */
export const widgetOrigin = Config.schema(OriginSchema, WIDGET_ORIGIN_SETTING).pipe(Config.withDefault(STUDIO_ORIGIN));

/**
 * The metadata of the widget resource's listing: the frame's policy and border. The listing is registered once, before
 * any request brings the Worker's settings, so it names no origin; the origin is on the contents.
 */
export const WIDGET_LISTING_META = WidgetResourceMetaSchema.make({
  ui: {
    csp: {
      connectDomains: [],
      resourceDomains: [],
    },
    prefersBorder: false,
  },
});

/**
 * The metadata of the widget resource's contents: the listing's, with the origin the widget's frame runs on.
 */
export const widgetContentsMeta = (domain: string) => {
  return WidgetResourceMetaSchema.make({
    ui: {
      ...WIDGET_LISTING_META.ui,
      domain,
    },
  });
};
