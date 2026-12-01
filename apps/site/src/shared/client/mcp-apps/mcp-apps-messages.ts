import { Schema } from 'effect';

/**
 * The JSON-RPC id of the one request the widget sends the host, `ui/initialize`, which the host's response names.
 */
export const INITIALIZE_REQUEST_ID = 1;

/**
 * The version of the MCP Apps specification the widget speaks.
 */
const PROTOCOL_VERSION = '2026-01-26';

/**
 * What the host sends a tool's widget once the tool ran: the tool's result, as the MCP `CallToolResult` the model
 * received, whose `_meta` reaches the widget alone, never the model, and carries what the widget draws (the card of a
 * draft, under `_meta.draftCard`). All of it is untrusted until decoded by the schema of the card that shows it.
 */
export const ToolResultSchema = Schema.Struct({
  _meta: Schema.Record(Schema.String, Schema.Json).pipe(Schema.optionalKey),
  content: Schema.Array(Schema.Json).pipe(Schema.optionalKey),
  structuredContent: Schema.Json.pipe(Schema.optionalKey),
});

/**
 * The host's `ui/notifications/tool-result`: the result of the tool call the widget was opened for, sent after the
 * widget's `ui/notifications/initialized` and again when the call's result changes.
 */
export const ToolResultNotificationSchema = Schema.Struct({
  jsonrpc: Schema.Literal('2.0'),
  method: Schema.Literal('ui/notifications/tool-result'),
  params: ToolResultSchema,
});

/**
 * The host's answer to the widget's `ui/initialize` request, which tells the widget it may announce itself ready.
 */
export const InitializeResponseSchema = Schema.Struct({
  id: Schema.Literal(INITIALIZE_REQUEST_ID),
  jsonrpc: Schema.Literal('2.0'),
  result: Schema.Json,
});

/**
 * The widget's `ui/initialize` request: who it is, what it can do (nothing the host needs to know of) and the
 * specification version it speaks.
 */
export const InitializeRequestSchema = Schema.Struct({
  id: Schema.Literal(INITIALIZE_REQUEST_ID),
  jsonrpc: Schema.Literal('2.0'),
  method: Schema.Literal('ui/initialize'),
  params: Schema.Struct({
    appCapabilities: Schema.Struct({}),
    appInfo: Schema.Struct({
      name: Schema.String,
      version: Schema.String,
    }),
    protocolVersion: Schema.String,
  }),
});

/**
 * The widget's `ui/notifications/initialized`, after which the host sends the tool's input and result.
 */
export const InitializedNotificationSchema = Schema.Struct({
  jsonrpc: Schema.Literal('2.0'),
  method: Schema.Literal('ui/notifications/initialized'),
});

/**
 * The widget's `ui/open-link` request: the absolute URL it asks the host to open in the user's browser. The host
 * answers it; the widget takes no action on the answer.
 */
export const OpenLinkRequestSchema = Schema.Struct({
  id: Schema.Int,
  jsonrpc: Schema.Literal('2.0'),
  method: Schema.Literal('ui/open-link'),
  params: Schema.Struct({
    url: Schema.String,
  }),
});

/**
 * Everything the widget posts to the host.
 */
export const WidgetMessageSchema = Schema.Union([InitializeRequestSchema, InitializedNotificationSchema, OpenLinkRequestSchema]);

/**
 * The request the widget opens the conversation with.
 */
export const INITIALIZE_REQUEST = InitializeRequestSchema.make({
  id: INITIALIZE_REQUEST_ID,
  jsonrpc: '2.0',
  method: 'ui/initialize',
  params: {
    appCapabilities: {},
    appInfo: {
      name: 'flux-person-compose-studio-widget',
      version: '1.0.0',
    },
    protocolVersion: PROTOCOL_VERSION,
  },
});

/**
 * The notification that closes the opening of the conversation.
 */
export const INITIALIZED_NOTIFICATION = InitializedNotificationSchema.make({
  jsonrpc: '2.0',
  method: 'ui/notifications/initialized',
});
