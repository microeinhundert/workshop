import { Array, type Cause, Effect, Function, MutableRef, Option, Queue, Schema, Stream } from 'effect';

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
 * The target origin of a message before the host has answered `ui/initialize`: any, since the host's origin is not yet
 * known.
 */
const ANY_ORIGIN = '*';

/**
 * What an event reports for a sender without an origin of its own, which cannot be a target.
 */
const OPAQUE_ORIGINS = ['', 'null'];

/**
 * The origin the bridge posts to: the host's, as its answer to `ui/initialize` came from it, until then any.
 */
type HostOrigin = MutableRef.MutableRef<string>;

/**
 * Learns the host's origin from the event of its answer; an event that names none (an empty or opaque origin) leaves
 * the target as it was.
 */
const learnHostOrigin = (hostOrigin: HostOrigin, event: MessageEvent) => {
  if (Array.contains(OPAQUE_ORIGINS, event.origin)) {
    return;
  }

  MutableRef.set(hostOrigin, event.origin);
};

/**
 * Decodes a message as the host's answer to `ui/initialize`.
 */
const decodeInitializeResponse = Schema.decodeUnknownOption(InitializeResponseSchema);

/**
 * Decodes a message as the host's `ui/notifications/tool-result`.
 */
const decodeToolResult = Schema.decodeUnknownOption(ToolResultNotificationSchema);

/**
 * Whether the widget sits in a host's frame: opened top-level, a window is its own parent, and its own messages are not
 * a host's.
 */
const hasParentFrame = (viewWindow: BridgeWindow) => {
  return !Object.is(viewWindow.parent, viewWindow);
};

/**
 * Reads the messages the host sends: the answer to `ui/initialize` is met with `ui/notifications/initialized`, and a
 * tool result is offered to the stream. Anything else, from the host or from another frame, is not for the widget, and
 * a widget with no parent frame has no host to hear.
 */
const hearHost = (viewWindow: BridgeWindow, hostOrigin: HostOrigin, queue: Queue.Queue<typeof ToolResultSchema.Type, Cause.Done>) => {
  return (event: MessageEvent) => {
    if (!hasParentFrame(viewWindow) || event.source !== viewWindow.parent) {
      return;
    }

    Option.match(decodeInitializeResponse(event.data), {
      onNone: Function.constVoid,
      onSome: () => {
        learnHostOrigin(hostOrigin, event);
        viewWindow.parent.postMessage(INITIALIZED_NOTIFICATION, MutableRef.get(hostOrigin));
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
const requestOpenLink = (viewWindow: BridgeWindow, lastRequestId: MutableRef.MutableRef<number>, hostOrigin: HostOrigin) => {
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
        MutableRef.get(hostOrigin),
      );
    });
  };
};

/**
 * The bridge over the `postMessage` channel between the widget's window and the host's frame (MCP Apps, "ui/*"
 * JSON-RPC): reading `toolResults` listens for the host first, then sends `ui/initialize`, so no answer is missed; an
 * `openLink` asks the host to open a URL (`ui/open-link`) and leaves its answer unread. The request for `ui/initialize`
 * goes to any origin; every message after the host's answer goes to the origin that answer came from.
 */
export const windowBridge = (viewWindow: BridgeWindow): McpAppsBridgePort => {
  const lastRequestId = MutableRef.make(INITIALIZE_REQUEST_ID);
  const hostOrigin = MutableRef.make(ANY_ORIGIN);

  return {
    openLink: requestOpenLink(viewWindow, lastRequestId, hostOrigin),
    toolResults: Stream.callback<typeof ToolResultSchema.Type>((queue) => {
      const listener = hearHost(viewWindow, hostOrigin, queue);

      return Effect.acquireRelease(
        Effect.sync(() => {
          viewWindow.addEventListener('message', listener);
          viewWindow.parent.postMessage(INITIALIZE_REQUEST, ANY_ORIGIN);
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
