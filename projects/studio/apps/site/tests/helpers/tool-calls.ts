import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, Predicate, type Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { OWNER } from '#tests/helpers/addresses.ts';
import { decodeReplyResult, McpReplySchema } from '#tests/helpers/mcp-replies.ts';
import { responseJson } from '#tests/helpers/response-bodies.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';
import { decodeToolSuccess, type ToolName, type ToolSuccess } from '#tests/helpers/tool-success.ts';
import type { Send } from '#tests/helpers/worker-requests.ts';

/**
 * MCP protocol version the fixture's client speaks: the stateless revision the Studio serves.
 */
const PROTOCOL_VERSION = '2026-07-28';

/**
 * Sends one JSON-RPC message to the MCP endpoint as a user and succeeds with its decoded reply.
 */
type Mcp = (method: string, params?: WireArguments, user?: null | string) => Effect.Effect<typeof McpReplySchema.Type, Schema.SchemaError>;

/**
 * Calls a tool through MCP as a user and succeeds with its result.
 */
type Call = (name: string, args?: WireArguments, user?: null | string) => Effect.Effect<McpSchema.CallToolResult, Schema.SchemaError>;

/**
 * Calls a tool that must succeed.
 */
export type Tool = <Name extends ToolName>(name: Name, args?: WireArguments, user?: null | string) => Effect.Effect<ToolSuccess<Name>, Schema.SchemaError>;

/**
 * Calls a tool that must fail and succeeds with the message of its failure.
 */
type ToolError = (
  name: ToolName,
  args?: WireArguments,
  user?: null | string,
) => Effect.Effect<
  {
    readonly message: string;
  },
  Schema.SchemaError
>;

/**
 * The ways a test calls Studio tools over MCP: raw messages, any tool call, the images a read delivers, a tool that must
 * succeed and a tool that must fail.
 */
export interface ToolCalls {
  /**
   * Use it to test the wire shape or size: it succeeds with the raw `CallToolResult` (content blocks, `_meta`,
   * `isError`, the structured content as sent), whatever the outcome, and nothing is decoded. A size test written with
   * `tool` measures the decoded value, not what crosses the wire.
   *
   * ```ts
   * const result = yield* fixture.call('compose_poll', { draftId });
   * const text = yield* Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown))(result.structuredContent);
   * expect(text.length).toBeLessThan(2_000);
   * ```
   */
  readonly call: Call;
  readonly mcp: Mcp;
  readonly readImages: (draftId: string) => Effect.Effect<readonly Uint8Array[], Schema.SchemaError>;
  /**
   * Use it to test behaviour: it dies when the call fails and succeeds with the structured content decoded through the
   * tool's success schema, so optional fields such as a poll's `progress` are `Option`s.
   *
   * ```ts
   * const poll = yield* fixture.tool('compose_poll', { draftId });
   * expect(Option.isSome(poll.progress)).toBe(true);
   * ```
   */
  readonly tool: Tool;
  readonly toolError: ToolError;
}

/**
 * Routing headers of a stateless MCP request; a tool call also names its tool and a resource read its URI.
 */
const mcpHeaders = (method: string, params: WireArguments) => {
  const headers = {
    accept: 'application/json, text/event-stream',
    'mcp-method': method,
    'mcp-protocol-version': PROTOCOL_VERSION,
  };

  const target = Predicate.isString(params.name) ? params.name : params.uri;

  if (!Predicate.isString(target)) {
    return headers;
  }

  return {
    ...headers,
    'mcp-name': target,
  };
};

/**
 * Sends one JSON-RPC message to the MCP endpoint the way a server-side MCP client does, without a browser origin,
 * and succeeds with its decoded reply.
 */
const createMcp = (send: Send): Mcp => {
  return Effect.fn('Studio.mcp')(function* (method: string, params: WireArguments = {}, user: null | string = OWNER) {
    const _meta = {
      'io.modelcontextprotocol/clientCapabilities': {},
      'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION,
    };

    const body = {
      id: 1,
      jsonrpc: '2.0',
      method,
      params: {
        ...params,
        _meta,
      },
    };

    const response = yield* send('/mcp', {
      body,
      headers: mcpHeaders(method, params),
      requestOrigin: null,
      user,
    });

    return yield* responseJson(response, McpReplySchema);
  });
};

/**
 * Calls a tool through MCP and succeeds with its result; a call the server rejects fails the test loudly.
 */
const createCall = (mcp: Mcp): Call => {
  return Effect.fn('Studio.call')(function* (name: string, args: WireArguments = {}, user: null | string = OWNER) {
    const reply = yield* mcp(
      'tools/call',
      {
        arguments: args,
        name,
      },
      user,
    );

    return yield* decodeReplyResult(reply, McpSchema.CallToolResult);
  });
};

/**
 * Calls a tool that must succeed and succeeds with its structured content, decoded through the tool's success
 * schema; the fixture dies loudly when setup is wrong.
 */
const createTool = (call: Call): Tool => {
  return Effect.fn('Studio.tool')(function* <Name extends ToolName>(name: Name, args: WireArguments = {}, user: null | string = OWNER) {
    const result = yield* call(name, args, user);

    if (result.isError === true) {
      const reply = yield* summaryText(result);

      return yield* Effect.die(`Tool call failed: ${name} ${reply}`);
    }

    return yield* decodeToolSuccess(name, result);
  });
};

/**
 * Calls a tool that must fail and succeeds with the message of its failure: the text of an error result, or the
 * message of the JSON-RPC error that refused undecodable arguments.
 */
const createToolError = (mcp: Mcp): ToolError => {
  return Effect.fn('Studio.toolError')(function* (name: ToolName, args: WireArguments = {}, user: null | string = OWNER) {
    const reply = yield* mcp(
      'tools/call',
      {
        arguments: args,
        name,
      },
      user,
    );

    if (Predicate.isNotUndefined(reply.error)) {
      return {
        message: reply.error.message,
      };
    }

    const result = yield* decodeReplyResult(reply, McpSchema.CallToolResult);

    if (result.isError !== true) {
      return yield* Effect.die(`Tool call unexpectedly succeeded: ${name}`);
    }

    return {
      message: yield* summaryText(result),
    };
  });
};

/**
 * Reads a draft over MCP and succeeds with the bytes of the images it delivers as image content.
 */
const createReadImages = (call: Call): ToolCalls['readImages'] => {
  return Effect.fn('Studio.readImages')(function* (draftId: string) {
    const result = yield* call('compose_read', {
      draftId,
    });

    return Array.map(blocksOf(result, McpSchema.ImageContent), (image) => {
      return image.data;
    });
  });
};

/**
 * The ways a test calls Studio tools over MCP.
 */
export const toolCalls = (send: Send): ToolCalls => {
  const mcp = createMcp(send);
  const call = createCall(mcp);

  return {
    call,
    mcp,
    readImages: createReadImages(call),
    tool: createTool(call),
    toolError: createToolError(mcp),
  };
};
