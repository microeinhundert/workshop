import { Array, Data, Effect, MutableRef, Stream } from 'effect';

import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import type { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { HostFileSchema, type ToolCallSchema, type ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';

/**
 * What a widget asked of the bridge: the tool call, the link, the message or the file it passed.
 */
export type BridgeRequest = Data.TaggedEnum<{
  readonly CallTool: {
    readonly call: typeof ToolCallSchema.Type;
  };
  readonly OpenLink: {
    readonly url: string;
  };
  readonly SendMessage: {
    readonly text: string;
  };
  readonly UploadFile: {
    readonly file: File;
  };
}>;

/**
 * Constructors and guards of the requests a widget makes of the bridge.
 */
export const BridgeRequest = Data.taggedEnum<BridgeRequest>();

/**
 * How a recording bridge answers: the result a tool call comes to and the file an upload comes to, each an effect so a
 * test can make it fail or wait.
 */
export interface BridgeAnswers {
  readonly callTool: (call: typeof ToolCallSchema.Type) => Effect.Effect<typeof ToolResultSchema.Type, HostRequestFailed>;
  readonly uploadFile: (file: File) => Effect.Effect<typeof HostFileSchema.Type, HostRequestFailed>;
}

/**
 * The file the host answers an upload with.
 */
export const HOSTED_FILE = HostFileSchema.make({
  downloadUrl: 'https://files.oaiusercontent.com/uploaded.png?signature=test-private',
  fileId: HostFileIdSchema.make('file-uploaded'),
});

/**
 * The result the host answers a tool call with.
 */
export const SAVED_RESULT: typeof ToolResultSchema.Type = {
  structuredContent: {
    status: 'saved',
  },
};

/**
 * The answers of a bridge whose host succeeds.
 */
const DEFAULT_ANSWERS: BridgeAnswers = {
  callTool: () => {
    return Effect.succeed(SAVED_RESULT);
  },
  uploadFile: () => {
    return Effect.succeed(HOSTED_FILE);
  },
};

/**
 * Appends a request to the log when the widget makes it, then answers it as the answer says.
 */
const answered = <Answer, Failure>(requests: MutableRef.MutableRef<readonly BridgeRequest[]>, request: BridgeRequest, answer: Effect.Effect<Answer, Failure>) => {
  const record = Effect.sync(() => {
    MutableRef.update(requests, Array.append(request));
  });

  return Effect.andThen(record, answer);
};

/**
 * The operations of the bridge that need no answer: opening a link and adding a message to the conversation.
 */
const unanswered = (requests: MutableRef.MutableRef<readonly BridgeRequest[]>) => {
  return {
    openLink: (url: string) => {
      return answered(
        requests,
        BridgeRequest.OpenLink({
          url,
        }),
        Effect.void,
      );
    },
    sendMessage: (text: string) => {
      return answered(
        requests,
        BridgeRequest.SendMessage({
          text,
        }),
        Effect.void,
      );
    },
  };
};

/**
 * The bridge over a log, answering as the given answers say.
 */
const bridgeOver = (requests: MutableRef.MutableRef<readonly BridgeRequest[]>, answers: BridgeAnswers): McpAppsBridgePort => {
  return {
    ...unanswered(requests),
    callTool: (call) => {
      return answered(
        requests,
        BridgeRequest.CallTool({
          call,
        }),
        answers.callTool(call),
      );
    },
    toolResults: Stream.empty,
    uploadFile: (file) => {
      return answered(
        requests,
        BridgeRequest.UploadFile({
          file,
        }),
        answers.uploadFile(file),
      );
    },
  };
};

/**
 * A bridge that records every request of the widget in order and answers as the given answers say, by default with
 * {@link HOSTED_FILE} and {@link SAVED_RESULT}; it hears no tool results.
 */
export const recordingBridge = (answers: Partial<BridgeAnswers> = {}) => {
  const requests = MutableRef.make<readonly BridgeRequest[]>([]);

  return {
    bridge: bridgeOver(requests, {
      callTool: answers.callTool ?? DEFAULT_ANSWERS.callTool,
      uploadFile: answers.uploadFile ?? DEFAULT_ANSWERS.uploadFile,
    }),
    requests,
  };
};
