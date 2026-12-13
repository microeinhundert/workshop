import { Array, Data, Effect, MutableRef, Option, Stream } from 'effect';

import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import type { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { type ConversationMessageSchema, HostFileSchema, type SharedImagesSchema, type ToolCallSchema, type ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';

/**
 * What a widget asked of the bridge: the tool call, the link, the message, the file or the images it passed.
 */
export type BridgeRequest = Data.TaggedEnum<{
  readonly CallTool: {
    readonly call: typeof ToolCallSchema.Type;
  };
  readonly OpenLink: {
    readonly url: string;
  };
  readonly SendMessage: {
    readonly message: typeof ConversationMessageSchema.Type;
  };
  readonly ShowImages: {
    readonly images: typeof SharedImagesSchema.Type;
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
 * How a recording bridge answers: the result a tool call comes to, the file an upload comes to, each an effect so a
 * test can make it fail or wait, the photo a chosen one is prepared as and what the host holds as the widget's state.
 */
export interface BridgeAnswers {
  readonly callTool: (call: typeof ToolCallSchema.Type) => Effect.Effect<typeof ToolResultSchema.Type, HostRequestFailed>;
  readonly preparePhoto: (photo: File) => Effect.Effect<File>;
  readonly sharedImages: Option.Option<typeof SharedImagesSchema.Type>;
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
  preparePhoto: Effect.succeed,
  sharedImages: Option.none(),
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
    sendMessage: (message: typeof ConversationMessageSchema.Type) => {
      return answered(
        requests,
        BridgeRequest.SendMessage({
          message,
        }),
        Effect.void,
      );
    },
  };
};

/**
 * The operation of the bridge that shows the model images, which needs no answer either.
 */
const shown = (requests: MutableRef.MutableRef<readonly BridgeRequest[]>) => {
  return {
    showImages: (images: typeof SharedImagesSchema.Type) => {
      return answered(
        requests,
        BridgeRequest.ShowImages({
          images,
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
    ...shown(requests),
    callTool: (call) => {
      return answered(
        requests,
        BridgeRequest.CallTool({
          call,
        }),
        answers.callTool(call),
      );
    },
    hostThemes: Stream.empty,
    preparePhoto: answers.preparePhoto,
    sharedImages: Effect.succeed(answers.sharedImages),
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
 * {@link HOSTED_FILE} and {@link SAVED_RESULT}, a chosen photo prepared as it is and a host that holds no widget state;
 * it hears no tool results and no themes.
 */
export const recordingBridge = (answers: Partial<BridgeAnswers> = {}) => {
  const requests = MutableRef.make<readonly BridgeRequest[]>([]);

  return {
    bridge: bridgeOver(requests, {
      callTool: answers.callTool ?? DEFAULT_ANSWERS.callTool,
      preparePhoto: answers.preparePhoto ?? DEFAULT_ANSWERS.preparePhoto,
      sharedImages: answers.sharedImages ?? DEFAULT_ANSWERS.sharedImages,
      uploadFile: answers.uploadFile ?? DEFAULT_ANSWERS.uploadFile,
    }),
    requests,
  };
};
