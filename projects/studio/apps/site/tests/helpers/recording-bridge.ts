import { Array, Effect, MutableRef, Stream } from 'effect';

import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { HostFileSchema, type ToolCallSchema, type ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';

/**
 * What a widget asked of the bridge, in the order it asked.
 */
export type BridgeRequest =
  | {
      readonly _tag: 'CallTool';
      readonly call: typeof ToolCallSchema.Type;
    }
  | {
      readonly _tag: 'OpenLink';
      readonly url: string;
    }
  | {
      readonly _tag: 'SendMessage';
      readonly text: string;
    }
  | {
      readonly _tag: 'UploadFile';
      readonly file: File;
    };

/**
 * How a recording bridge answers: the file an upload comes to and the result a tool call comes to, each an effect so a
 * test can make it fail; a test that needs one to fail passes its own.
 */
export interface BridgeAnswers {
  readonly callTool: (call: typeof ToolCallSchema.Type) => ReturnType<McpAppsBridgePort['callTool']>;
  readonly uploadFile: (file: File) => ReturnType<McpAppsBridgePort['uploadFile']>;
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
 * A bridge that records every request of the widget in order and answers as the given answers say, by default with
 * {@link HOSTED_FILE} and {@link SAVED_RESULT}; it hears no tool results.
 */
export const recordingBridge = (answers: Partial<BridgeAnswers> = {}) => {
  const requests = MutableRef.make<readonly BridgeRequest[]>([]);

  const record = (request: BridgeRequest) => {
    return Effect.sync(() => {
      MutableRef.update(requests, Array.append(request));
    });
  };

  const bridge: McpAppsBridgePort = {
    callTool: (call) => {
      return Effect.andThen(
        record({
          _tag: 'CallTool',
          call,
        }),
        (answers.callTool ?? DEFAULT_ANSWERS.callTool)(call),
      );
    },
    openLink: (url) => {
      return record({
        _tag: 'OpenLink',
        url,
      });
    },
    sendMessage: (text) => {
      return record({
        _tag: 'SendMessage',
        text,
      });
    },
    toolResults: Stream.empty,
    uploadFile: (file) => {
      return Effect.andThen(
        record({
          _tag: 'UploadFile',
          file,
        }),
        (answers.uploadFile ?? DEFAULT_ANSWERS.uploadFile)(file),
      );
    },
  };

  return {
    bridge,
    requests,
  };
};
