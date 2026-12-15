import { Subscription } from '@effect/ui';
import { Stream } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';

/**
 * The name of the Subscription through which the widget hears the host's tool results.
 */
export const TOOL_RESULTS_SUBSCRIPTION = 'ToolResults';

/**
 * The tool results the MCP Apps host sends, as the widget's messages, for as long as the widget runs: the bridge opens
 * the conversation with the host when the stream starts, which a Subscription does in the browser only.
 */
export const TOOL_RESULTS = Subscription.make(
  TOOL_RESULTS_SUBSCRIPTION,
  Stream.unwrap(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return mcpAppsBridge.toolResults;
    }),
  ).pipe(
    Stream.map((result) => {
      return WidgetAppMessage.ReceivedToolResult({
        result,
      });
    }),
  ),
);
