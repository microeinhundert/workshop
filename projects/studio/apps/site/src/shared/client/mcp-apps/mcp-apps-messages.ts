import { Schema } from 'effect';

import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';
import { ImageBytesSchema } from '#src/shared/model/images.ts';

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
 * A call of a tool of the Studio's server, by its name and with its arguments, as JSON.
 */
export const ToolCallSchema = Schema.Struct({
  arguments: Schema.Record(Schema.String, Schema.Json),
  name: Schema.String,
});

/**
 * The widget's `tools/call` request: the call of a tool of the Studio's server, which the host forwards to it and
 * answers with the tool's result.
 */
export const ToolCallRequestSchema = Schema.Struct({
  id: Schema.Int,
  jsonrpc: Schema.Literal('2.0'),
  method: Schema.Literal('tools/call'),
  params: ToolCallSchema,
});

/**
 * A message the widget adds to the conversation as the user's: its text, and the images the model receives with it.
 */
export const ConversationMessageSchema = Schema.Struct({
  images: Schema.Array(ImageBytesSchema),
  text: Schema.String,
});

/**
 * A content block of a `ui/message` request, as MCP writes one: a text, or an image as base64 with its media type.
 */
export const MessageBlockSchema = Schema.Union([
  Schema.Struct({
    text: Schema.String,
    type: Schema.Literal('text'),
  }),
  Schema.Struct({
    data: Schema.String,
    mimeType: Schema.String,
    type: Schema.Literal('image'),
  }),
]);

/**
 * The widget's `ui/message` request: a message the host adds to the conversation as the user's, after which the model
 * answers it. Its content is a list of blocks (OpenAI's MCP Apps extension, `MessageParams`). The widget takes no
 * action on the host's answer.
 */
export const MessageRequestSchema = Schema.Struct({
  id: Schema.Int,
  jsonrpc: Schema.Literal('2.0'),
  method: Schema.Literal('ui/message'),
  params: Schema.Struct({
    content: Schema.Array(MessageBlockSchema),
    role: Schema.Literal('user'),
  }),
});

/**
 * The answer to `ui/initialize` of a host that takes image blocks in `ui/message`: it says so under
 * `hostCapabilities.message.image`.
 */
export const ImageMessageHostSchema = Schema.Struct({
  hostCapabilities: Schema.Struct({
    message: Schema.Struct({
      image: Schema.Json,
    }),
  }),
});

/**
 * The host's answer to a request of the widget that failed, by the request's id, with the error it failed with.
 */
export const ErrorResponseSchema = Schema.Struct({
  error: Schema.Struct({
    message: Schema.String,
  }),
  id: Schema.Int,
  jsonrpc: Schema.Literal('2.0'),
});

/**
 * The host's answer to a request of the widget, by the request's id: its result, or the error it failed with.
 */
export const ResponseSchema = Schema.Union([
  Schema.Struct({
    id: Schema.Int,
    jsonrpc: Schema.Literal('2.0'),
    result: Schema.Json,
  }),
  ErrorResponseSchema,
]);

/**
 * The result of a tool the widget called, as the host's answer to `tools/call` carries it: the tool's result, which
 * `isError` marks as a failure, whose text content says why.
 */
export const CallToolResultSchema = Schema.Struct({
  ...ToolResultSchema.fields,
  isError: Schema.Boolean.pipe(Schema.optionalKey),
});

/**
 * A file the widget uploaded to the host (ChatGPT's file extension, `window.openai.uploadFile`): its ID and the
 * temporary link the host serves it at.
 */
export const HostFileSchema = Schema.Struct({
  downloadUrl: Schema.NonEmptyString,
  fileId: HostFileIdSchema,
});

/**
 * What the widget shows the model through ChatGPT's widget state (`window.openai.setWidgetState`): the text the model
 * sees, the IDs of the uploaded files it receives as images, and the UI-only record of what was shared, which the model
 * does not see and the host hands back when it mounts the widget again (`window.openai.widgetState`).
 */
export const SharedImagesSchema = Schema.Struct({
  imageIds: Schema.Array(HostFileIdSchema),
  modelContent: Schema.String,
  privateContent: Schema.Json,
});

/**
 * Everything the widget posts to the host.
 */
export const WidgetMessageSchema = Schema.Union([InitializeRequestSchema, InitializedNotificationSchema, MessageRequestSchema, OpenLinkRequestSchema, ToolCallRequestSchema]);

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
