import { Array, type Cause, Console, Effect, flow, MutableHashMap, MutableRef, type Predicate, Queue, Result, Schema, Stream, Struct } from 'effect';

import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { type HostFileApi, uploadToHost } from '#src/shared/client/mcp-apps/mcp-apps-host-files.ts';
import { hostThemes } from '#src/shared/client/mcp-apps/mcp-apps-host-theme.ts';
import { readSharedImages, showImagesOnHost, type WidgetStateApi } from '#src/shared/client/mcp-apps/mcp-apps-host-widget-state.ts';
import { messageBlocks } from '#src/shared/client/mcp-apps/mcp-apps-message-blocks.ts';
import {
  type ConversationMessageSchema,
  ImageMessageHostSchema,
  INITIALIZE_REQUEST,
  INITIALIZE_REQUEST_ID,
  INITIALIZED_NOTIFICATION,
  InitializeResponseSchema,
  ResponseSchema,
  type ToolCallSchema,
  ToolResultNotificationSchema,
  type ToolResultSchema,
  type WidgetMessageSchema,
} from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { awaitCall, type PendingCalls, settleCall } from '#src/shared/client/mcp-apps/mcp-apps-tool-calls.ts';
import { encodePhoto, type PhotoWindow } from '#src/shared/client/photo-encoding.ts';

/**
 * The window of a widget, as far as the bridge uses it: it hears message events, its parent is the host's frame, which
 * it posts to, and it may hold the host's ChatGPT extension, through which it uploads files and sets its widget state,
 * and the browser's image APIs, through which it prepares a photo for upload.
 */
export interface BridgeWindow extends Stream.EventListener<MessageEvent>, PhotoWindow {
  readonly openai?: HostFileApi & WidgetStateApi;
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
 * What the bridge keeps of its conversation with the host: the origin it posts to, the id of the last request it sent,
 * the tool calls it waits on and whether the host takes image blocks in a message, which it does not until its answer
 * to `ui/initialize` says so.
 */
interface Conversation {
  readonly hostOrigin: HostOrigin;
  readonly hostTakesImages: MutableRef.MutableRef<boolean>;
  readonly lastRequestId: MutableRef.MutableRef<number>;
  readonly pending: PendingCalls;
}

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
 * Writes a message as JSON text: the structured clone of `postMessage` carries `undefined`, which JSON drops as the
 * value of an object key and writes as `null` in an array, and which no JSON schema accepts.
 */
const encodeJsonText = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

/**
 * Decodes the message of a host's event by a schema of JSON, after writing it as JSON text, so a value the host left
 * `undefined` reads as an absent key rather than failing the whole message.
 */
const decodeHostMessage = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return flow(Struct.get<MessageEvent, 'data'>('data'), encodeJsonText, Result.flatMap(Schema.decodeUnknownResult(Schema.fromJsonString(schema))));
};

/**
 * Decodes a message as the host's answer to `ui/initialize`.
 */
const decodeInitializeResponse = decodeHostMessage(InitializeResponseSchema);

/**
 * Decodes a message as the host's `ui/notifications/tool-result`.
 */
const decodeToolResult = decodeHostMessage(ToolResultNotificationSchema);

/**
 * Decodes a message as the host's answer to a request of the widget.
 */
const decodeResponse = decodeHostMessage(ResponseSchema);

/**
 * Whether the host's answer to `ui/initialize` says it takes image blocks in a message.
 */
const takesImageMessages = Schema.is(ImageMessageHostSchema);

/**
 * Whether a message carries the id of `ui/initialize`, as the host's answer to it does.
 */
const carriesInitializeId = Schema.is(
  Schema.Struct({
    id: Schema.Literal(INITIALIZE_REQUEST_ID),
  }),
);

/**
 * Whether a message carries a request id, as the host's answer to a request does.
 */
const carriesRequestId = Schema.is(
  Schema.Struct({
    id: Schema.Int,
  }),
);

/**
 * Whether a message names a method, as a request or notification of the host does and its answer does not.
 */
const namesMethod = Schema.is(
  Schema.Struct({
    method: Schema.Unknown,
  }),
);

/**
 * Whether a message names `ui/notifications/tool-result`.
 */
const namesToolResult = Schema.is(
  Schema.Struct({
    method: Schema.Literal(ToolResultNotificationSchema.fields.method.literal),
  }),
);

/**
 * Whether an event's message means to answer `ui/initialize`, read or not: one with its id and no method.
 */
const meansInitializeAnswer = ({ data }: MessageEvent) => {
  return carriesInitializeId(data) && !namesMethod(data);
};

/**
 * Whether an event's message means to answer a request of the widget other than `ui/initialize`, read or not: one
 * with a request id that is not the id of `ui/initialize`, and no method.
 */
const meansAnswer = ({ data }: MessageEvent) => {
  if (carriesInitializeId(data)) {
    return false;
  }

  return carriesRequestId(data) && !namesMethod(data);
};

/**
 * Whether an event's message means to be a tool result, read or not.
 */
const meansToolResult = ({ data }: MessageEvent) => {
  return namesToolResult(data);
};

/**
 * Logged, with the schema's issue, when the host sends a message meant for the widget that it cannot read, which
 * otherwise leaves the widget waiting without a trace.
 */
const UNREADABLE_MESSAGE_WARNING = 'The Studio widget could not read a message of the host:';

/**
 * One kind of the host's messages, and what the widget does with it.
 */
interface MessageKind<Message> {
  /**
   * Decodes an event's message as this kind.
   */
  readonly decode: (event: MessageEvent) => Result.Result<Message, Schema.SchemaError>;

  /**
   * Whether an event's message means to be of this kind, whether it decodes or not.
   */
  readonly means: Predicate.Predicate<MessageEvent>;

  /**
   * The name of the kind, in a warning.
   */
  readonly name: string;

  /**
   * What the widget does with a message of this kind it read.
   */
  readonly onRead: (message: Message) => void;
}

/**
 * Where the messages the widget reads go: the tool results to the stream, and every effect of a message (a warning of
 * one meant for the widget that it cannot read, the settling of a tool call) to the runtime of the listener.
 */
interface Hearing {
  readonly queue: Queue.Queue<typeof ToolResultSchema.Type, Cause.Done>;
  readonly run: (effect: Effect.Effect<void>) => void;
}

/**
 * Reads one kind of the host's messages: a message that decodes is handed on, and one that fails but means to be of
 * that kind is warned of under its name; any other message is not of that kind and passes in silence.
 */
const readMessage = <Message>(kind: MessageKind<Message>, { run }: Hearing) => {
  return (event: MessageEvent) => {
    Result.match(kind.decode(event), {
      onFailure: (error) => {
        if (kind.means(event)) {
          run(Console.warn(UNREADABLE_MESSAGE_WARNING, `${kind.name}: ${error.message}`));
        }
      },
      onSuccess: kind.onRead,
    });
  };
};

/**
 * Whether the widget sits in a host's frame: opened top-level, a window is its own parent, and its own messages are not
 * a host's.
 */
const hasParentFrame = (viewWindow: BridgeWindow) => {
  return !Object.is(viewWindow.parent, viewWindow);
};

/**
 * The host's answer to `ui/initialize`, which the widget meets with `ui/notifications/initialized`, posted to the
 * origin the answer came from, and which says whether the host takes image blocks in a message.
 */
const initializeAnswer = (viewWindow: BridgeWindow, { hostOrigin, hostTakesImages }: Conversation, event: MessageEvent): MessageKind<typeof InitializeResponseSchema.Type> => {
  return {
    decode: decodeInitializeResponse,
    means: meansInitializeAnswer,
    name: 'the answer to ui/initialize',
    onRead: ({ result }) => {
      learnHostOrigin(hostOrigin, event);
      MutableRef.set(hostTakesImages, takesImageMessages(result));
      viewWindow.parent.postMessage(INITIALIZED_NOTIFICATION, MutableRef.get(hostOrigin));
    },
  };
};

/**
 * The host's `ui/notifications/tool-result`, whose result the widget offers to the stream.
 */
const toolResult = ({ queue }: Hearing): MessageKind<typeof ToolResultNotificationSchema.Type> => {
  return {
    decode: decodeToolResult,
    means: meansToolResult,
    name: 'ui/notifications/tool-result',
    onRead: ({ params }) => {
      Queue.offerUnsafe(queue, params);
    },
  };
};

/**
 * The host's answer to a request of the widget, which settles the tool call it names.
 */
const answer = ({ pending }: Conversation, { run }: Hearing): MessageKind<typeof ResponseSchema.Type> => {
  return {
    decode: decodeResponse,
    means: meansAnswer,
    name: 'an answer of the host',
    onRead: (response) => {
      run(settleCall(pending, response));
    },
  };
};

/**
 * Reads the messages the host sends: the answer to `ui/initialize`, a tool result and an answer to a request of the
 * widget; any of them that cannot be read is warned of. Anything else, from the host or from another frame, is not for
 * the widget, and a widget with no parent frame has no host to hear.
 */
const hearHost = (viewWindow: BridgeWindow, conversation: Conversation, hearing: Hearing) => {
  return (event: MessageEvent) => {
    if (!hasParentFrame(viewWindow) || event.source !== viewWindow.parent) {
      return;
    }

    readMessage(initializeAnswer(viewWindow, conversation, event), hearing)(event);
    readMessage(toolResult(hearing), hearing)(event);
    readMessage(answer(conversation, hearing), hearing)(event);
  };
};

/**
 * Posts a message to the host, at the origin the conversation knows it by. A post that throws is a defect, not a
 * failure the caller handles: a browser drops a message whose target origin is not the recipient's without a word, so
 * a host frame at another origin than its answer's never makes the post throw, and what does (a target origin that
 * does not parse, a message the structured clone cannot copy) is a mistake of the widget's code. The DOM of the tests
 * (happy-dom) throws a `SecurityError` for the mismatched origin instead, which the origin tests read as the sign that
 * the post was addressed elsewhere.
 */
const postToHost = (viewWindow: BridgeWindow, { hostOrigin }: Conversation, message: typeof WidgetMessageSchema.Type) => {
  viewWindow.parent.postMessage(message, MutableRef.get(hostOrigin));
};

/**
 * Posts a `ui/open-link` request for a URL, under the next request id after the last one the widget used.
 */
const requestOpenLink = (viewWindow: BridgeWindow, conversation: Conversation) => {
  return (url: string) => {
    return Effect.sync(() => {
      postToHost(viewWindow, conversation, {
        id: MutableRef.incrementAndGet(conversation.lastRequestId),
        jsonrpc: '2.0',
        method: 'ui/open-link',
        params: {
          url,
        },
      });
    });
  };
};

/**
 * Posts a `ui/message` request that adds a message to the conversation as the user's, under the next request id.
 */
const requestMessage = (viewWindow: BridgeWindow, conversation: Conversation) => {
  return (message: typeof ConversationMessageSchema.Type) => {
    return Effect.sync(() => {
      postToHost(viewWindow, conversation, {
        id: MutableRef.incrementAndGet(conversation.lastRequestId),
        jsonrpc: '2.0',
        method: 'ui/message',
        params: {
          content: messageBlocks(message, MutableRef.get(conversation.hostTakesImages)),
          role: 'user',
        },
      });
    });
  };
};

/**
 * Posts a `tools/call` request under the next request id and waits on the host's answer to it.
 */
const requestToolCall = (viewWindow: BridgeWindow, conversation: Conversation) => {
  return (call: typeof ToolCallSchema.Type) => {
    return Effect.suspend(() => {
      const id = MutableRef.incrementAndGet(conversation.lastRequestId);

      return awaitCall(conversation.pending, id, () => {
        postToHost(viewWindow, conversation, {
          id,
          jsonrpc: '2.0',
          method: 'tools/call',
          params: call,
        });
      });
    });
  };
};

/**
 * The tool results the host sends: reading them listens for the host first, then sends `ui/initialize`, so no answer
 * is missed; the same listener settles the widget's tool calls and warns on the console of a message meant for the
 * widget that it cannot read.
 */
const hostToolResults = (viewWindow: BridgeWindow, conversation: Conversation) => {
  return Stream.callback<typeof ToolResultSchema.Type>(
    Effect.fnUntraced(function* (queue) {
      const context = yield* Effect.context();

      const listener = hearHost(viewWindow, conversation, {
        queue,
        run: (effect) => {
          Effect.runSyncWith(context)(effect);
        },
      });

      return yield* Effect.acquireRelease(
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
  );
};

/**
 * The bridge over the `postMessage` channel between the widget's window and the host's frame (MCP Apps JSON-RPC):
 * `toolResults` are the host's tool results, and `hostThemes` the themes it names; `callTool` sends `tools/call` and
 * waits on its answer, which only the listener of `toolResults` hears; `openLink` (`ui/open-link`) and `sendMessage`
 * (`ui/message`, with its images for a host whose answer to `ui/initialize` says it takes them) leave their answers
 * unread; `preparePhoto` re-encodes a photo through the browser's image APIs; `uploadFile` goes through the host's file
 * extension, and `showImages` and `sharedImages` through its widget-state extension. The request for `ui/initialize`
 * goes to any origin; every message after the host's answer goes to the origin that answer came from.
 */
export const windowBridge = (viewWindow: BridgeWindow): McpAppsBridgePort => {
  const conversation: Conversation = {
    hostOrigin: MutableRef.make(ANY_ORIGIN),
    hostTakesImages: MutableRef.make(false),
    lastRequestId: MutableRef.make(INITIALIZE_REQUEST_ID),
    pending: MutableHashMap.empty(),
  };

  return {
    callTool: requestToolCall(viewWindow, conversation),
    hostThemes: hostThemes(viewWindow),
    openLink: requestOpenLink(viewWindow, conversation),
    preparePhoto: encodePhoto(viewWindow),
    sendMessage: requestMessage(viewWindow, conversation),
    sharedImages: Effect.sync(() => {
      return readSharedImages(viewWindow);
    }),
    showImages: showImagesOnHost(viewWindow),
    toolResults: hostToolResults(viewWindow, conversation),
    uploadFile: uploadToHost(viewWindow),
  };
};
