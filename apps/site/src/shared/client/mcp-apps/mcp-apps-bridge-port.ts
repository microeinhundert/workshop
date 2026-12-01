import type { Stream } from 'effect';

import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * What a widget asks of the MCP Apps host that shows it. Today that is to hear the tool results the host sends: the
 * widget never calls tools itself. A widget that must tell the host something, such as opening a link, adds its
 * operation here and to the adapter (`windowBridge`), which owns the `postMessage` channel.
 */
export interface McpAppsBridgePort {
  /**
   * The results of the tool call the widget shows, in the order the host sends them: reading the stream opens the
   * conversation with the host (`ui/initialize`, then `ui/notifications/initialized`) and ends it when the stream does.
   */
  readonly toolResults: Stream.Stream<typeof ToolResultSchema.Type>;
}
