import { Context, Effect, Layer, Stream } from 'effect';

import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { type BridgeWindow, windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';

/**
 * The MCP Apps host that shows the widget, as a service, so a widget reaches it through a layer and a test answers it
 * without a host frame ({@link McpAppsBridge.layerTest}): {@link McpAppsBridge.layerWindow} speaks to the host over the
 * widget window's `postMessage` channel, the way MCP Apps hosts, ChatGPT among them, talk to the widgets they sandbox.
 */
export class McpAppsBridge extends Context.Service<McpAppsBridge, McpAppsBridgePort>()('@studio/site/shared/client/mcp-apps/mcp-apps-bridge/McpAppsBridge') {
  /**
   * A host that sends no tool result and takes every link request without opening it, for a test with no host frame: the
   * test hands the widget its results itself (a Subscription message) and checks the commands it issues.
   */
  static readonly layerTest = Layer.succeed(
    this,
    this.of({
      openLink: () => {
        return Effect.void;
      },
      toolResults: Stream.empty,
    }),
  );

  /**
   * The host behind the given widget window, the one the entry module passes; nothing happens until a widget reads
   * the host's tool results.
   */
  static readonly layerWindow = (viewWindow: BridgeWindow) => {
    return Layer.succeed(this, this.of(windowBridge(viewWindow)));
  };
}
