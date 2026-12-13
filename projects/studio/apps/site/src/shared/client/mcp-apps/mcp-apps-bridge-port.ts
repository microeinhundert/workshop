import type { Effect, Option, Stream } from 'effect';

import type { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import type { HostTheme } from '#src/shared/client/mcp-apps/mcp-apps-host-theme.ts';
import type { ConversationMessageSchema, HostFileSchema, SharedImagesSchema, ToolCallSchema, ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * What a widget asks of the MCP Apps host that shows it: to hear the tool results the host sends and the theme it draws
 * in, to call a tool of the Studio's server, to add a message to the conversation, to open a link in the user's
 * browser, to prepare a photo for upload and upload a file, to read what it shared with the model before and to show
 * the model images. A widget that must tell the host something more adds its operation here and to the adapter
 * (`windowBridge`), which owns the `postMessage` channel and the host's extensions of the window.
 */
export interface McpAppsBridgePort {
  /**
   * Calls a tool of the Studio's server through the host (`tools/call`) and answers its result; it fails when the host
   * refuses or fails the call or the tool's result is an error, with the reason the user is shown. The host's answer
   * is heard only while the widget reads `toolResults`.
   */
  readonly callTool: (call: typeof ToolCallSchema.Type) => Effect.Effect<typeof ToolResultSchema.Type, HostRequestFailed>;

  /**
   * The themes the host draws its conversation in, as it names them: in its answer to `ui/initialize` and whenever the
   * user switches between light and dark (`ui/notifications/host-context-changed`). Reading it only listens; the
   * conversation opens with `toolResults`.
   */
  readonly hostThemes: Stream.Stream<HostTheme>;

  /**
   * Asks the host to open an absolute URL in the user's browser (`ui/open-link`, the MCP Apps specification's
   * "open external" request); the host may refuse, and the widget does not wait for its answer.
   */
  readonly openLink: (url: string) => Effect.Effect<void>;

  /**
   * Prepares a photo the user chose for the host's upload, as a JPEG small enough for the host (`encodePhoto`); a photo
   * the widget cannot re-encode stays as it is, so preparing never fails.
   */
  readonly preparePhoto: (photo: File) => Effect.Effect<File>;

  /**
   * Adds a message to the conversation as the user's (`ui/message`), which the model then answers: its text and, for a
   * host that says it takes image blocks in a message, its images. The host may refuse, and the widget does not wait
   * for its answer.
   */
  readonly sendMessage: (message: typeof ConversationMessageSchema.Type) => Effect.Effect<void>;

  /**
   * What the widget shared with the model before, as the host holds it in the widget's state, none when it holds none;
   * a widget mounted again reads it to tell what it shared already, through ChatGPT's widget-state extension of MCP
   * Apps.
   */
  readonly sharedImages: Effect.Effect<Option.Option<typeof SharedImagesSchema.Type>>;

  /**
   * Shows the model images and their text through the widget's state (`window.openai.setWidgetState`), which is how
   * ChatGPT hands a model the files the widget uploaded; a host without the extension leaves it undone, and a host that
   * refuses it, or a state that cannot be encoded, fails with the reason.
   */
  readonly showImages: (images: typeof SharedImagesSchema.Type) => Effect.Effect<void, HostRequestFailed>;

  /**
   * The results of the tool call the widget shows, in the order the host sends them: reading the stream opens the
   * conversation with the host (`ui/initialize`, then `ui/notifications/initialized`) and ends it when the stream does.
   */
  readonly toolResults: Stream.Stream<typeof ToolResultSchema.Type>;

  /**
   * Uploads a file the user chose to the host and answers its ID and temporary download link, through ChatGPT's file
   * extension of MCP Apps; it fails with the reason the user is shown when the host offers no file upload or refuses.
   */
  readonly uploadFile: (file: File) => Effect.Effect<typeof HostFileSchema.Type, HostRequestFailed>;
}
