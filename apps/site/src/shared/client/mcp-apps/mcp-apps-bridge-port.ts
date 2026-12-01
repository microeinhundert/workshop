import type { Effect, Stream } from 'effect';

import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * What a widget asks of the MCP Apps host that shows it: to hear the tool results the host sends and to open a link in
 * the user's browser. The widget never calls tools itself. A widget that must tell the host something more adds its
 * operation here and to the adapter (`windowBridge`), which owns the `postMessage` channel.
 */
export interface McpAppsBridgePort {
  /**
   * Asks the host to open an absolute URL in the user's browser (`ui/open-link`, the MCP Apps specification's
   * "open external" request); the host may refuse, and the widget does not wait for its answer.
   */
  readonly openLink: (url: string) => Effect.Effect<void>;

  /**
   * The results of the tool call the widget shows, in the order the host sends them: reading the stream opens the
   * conversation with the host (`ui/initialize`, then `ui/notifications/initialized`) and ends it when the stream does.
   */
  readonly toolResults: Stream.Stream<typeof ToolResultSchema.Type>;
}
