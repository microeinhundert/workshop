import { type Cause, Effect, Function, MutableRef, Option, Queue, Schema, Stream } from 'effect';

import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { INITIALIZE_REQUEST, INITIALIZE_REQUEST_ID, INITIALIZED_NOTIFICATION, InitializeResponseSchema, ToolResultNotificationSchema, type ToolResultSchema, type WidgetMessageSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * The window of a widget, as far as the bridge uses it: it hears message events, and its parent is the host's frame,
 * which it posts to.
 */
export interface BridgeWindow extends Stream.EventListener<MessageEvent> {
  readonly parent: {
    readonly postMessage: (message: typeof WidgetMessageSchema.Type, targetOrigin: string) => void;
  };
}

/**
 * Decodes a message as the host's answer to `ui/initialize`.
 */
const decodeInitializeResponse = Schema.decodeUnknownOption(InitializeResponseSchema);

/**
 * Decodes a message as the host's `ui/notifications/tool-result`.
 */
const decodeToolResult = Schema.decodeUnknownOption(ToolResultNotificationSchema);

/**
 * Reads the messages the host sends: the answer to `ui/initialize` is met with `ui/notifications/initialized`, and a
 * tool result is offered to the stream. Anything else, from the host or from another frame, is not for the widget.
 */
const hearHost = (viewWindow: BridgeWindow, queue: Queue.Queue<typeof ToolResultSchema.Type, Cause.Done>) => {
  return (event: MessageEvent) => {
    if (event.source !== viewWindow.parent) {
      return;
    }

    Option.match(decodeInitializeResponse(event.data), {
      onNone: Function.constVoid,
      onSome: () => {
        viewWindow.parent.postMessage(INITIALIZED_NOTIFICATION, '*');
      },
    });

    Option.match(decodeToolResult(event.data), {
      onNone: Function.constVoid,
      onSome: ({ params }) => {
        Queue.offerUnsafe(queue, params);
      },
    });
  };
};

/**
 * Posts a `ui/open-link` request for a URL, under the next request id after the last one the widget used.
 */
const requestOpenLink = (viewWindow: BridgeWindow, lastRequestId: MutableRef.MutableRef<number>) => {
  return (url: string) => {
    return Effect.sync(() => {
      viewWindow.parent.postMessage(
        {
          id: MutableRef.incrementAndGet(lastRequestId),
          jsonrpc: '2.0',
          method: 'ui/open-link',
          params: {
            url,
          },
        },
        '*',
      );
    });
  };
};

/**
 * The bridge over the `postMessage` channel between the widget's window and the host's frame (MCP Apps, "ui/*"
 * JSON-RPC): reading `toolResults` listens for the host first, then sends `ui/initialize`, so no answer is missed; an
 * `openLink` asks the host to open a URL (`ui/open-link`) and leaves its answer unread.
 */
export const windowBridge = (viewWindow: BridgeWindow): McpAppsBridgePort => {
  const lastRequestId = MutableRef.make(INITIALIZE_REQUEST_ID);

  return {
    openLink: requestOpenLink(viewWindow, lastRequestId),
    toolResults: Stream.callback<typeof ToolResultSchema.Type>((queue) => {
      const listener = hearHost(viewWindow, queue);

      return Effect.acquireRelease(
        Effect.sync(() => {
          viewWindow.addEventListener('message', listener);
          viewWindow.parent.postMessage(INITIALIZE_REQUEST, '*');
        }),
        () => {
          return Effect.sync(() => {
            viewWindow.removeEventListener('message', listener);
          });
        },
      );
    }),
  };
};
