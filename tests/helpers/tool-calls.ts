import { Array, Effect, Predicate } from 'effect';
import { McpSchema } from 'effect/ai';

import { OWNER } from './addresses.ts';
import type { rpcClients } from './rpc-client.ts';
import { blocksOf, decodeReplyResult, decodeToolSuccess, McpReplySchema, summaryText, type ToolName } from './tool-results.ts';
import { responseJson, type Send } from './transport.ts';
import type { WireArguments } from './wire.ts';

/**
 * BFL key the fixture connects with.
 */
export const TEST_KEY = 'bfl-test-private-key';

/**
 * MCP protocol version the fixture's client speaks: the stateless revision the Studio serves.
 */
const PROTOCOL_VERSION = '2026-07-28';

/**
 * Routing headers of a stateless MCP request; a tool call also names its tool.
 */
const mcpHeaders = (method: string, params: WireArguments) => {
  const headers = { accept: 'application/json, text/event-stream', 'mcp-method': method, 'mcp-protocol-version': PROTOCOL_VERSION };

  if (!Predicate.isString(params.name)) {
    return headers;
  }

  return { ...headers, 'mcp-name': params.name };
};

/**
 * Sends one JSON-RPC message to the MCP endpoint the way a server-side MCP client does, without a browser origin,
 * and succeeds with its decoded reply.
 */
const createMcp = (send: Send) => {
  return Effect.fn('Studio.mcp')(function* (method: string, params: WireArguments = {}, user: null | string = OWNER) {
    const _meta = { 'io.modelcontextprotocol/clientCapabilities': {}, 'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION };
    const body = { id: 1, jsonrpc: '2.0', method, params: { ...params, _meta } };
    const response = yield* send('/mcp', { body, headers: mcpHeaders(method, params), requestOrigin: null, user });

    return yield* responseJson(response, McpReplySchema);
  });
};

/**
 * Calls a tool through MCP and succeeds with its result; a call the server rejects fails the test loudly.
 */
const createCall = (mcp: ReturnType<typeof createMcp>) => {
  return Effect.fn('Studio.call')(function* (name: string, args: WireArguments = {}, user: null | string = OWNER) {
    const reply = yield* mcp('tools/call', { arguments: args, name }, user);

    return yield* decodeReplyResult(reply, McpSchema.CallToolResult);
  });
};

/**
 * Calls a tool that must succeed and succeeds with its structured content, decoded through the tool's success
 * schema; the fixture dies loudly when setup is wrong.
 */
const createTool = (call: ReturnType<typeof createCall>) => {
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
const createToolError = (mcp: ReturnType<typeof createMcp>) => {
  return Effect.fn('Studio.toolError')(function* (name: ToolName, args: WireArguments = {}, user: null | string = OWNER) {
    const reply = yield* mcp('tools/call', { arguments: args, name }, user);

    if (reply.error !== undefined) {
      return { message: reply.error.message };
    }

    const result = yield* decodeReplyResult(reply, McpSchema.CallToolResult);

    if (result.isError !== true) {
      return yield* Effect.die(`Tool call unexpectedly succeeded: ${name}`);
    }

    return { message: yield* summaryText(result) };
  });
};

/**
 * Reads a draft over MCP and succeeds with the bytes of the images it delivers as image content.
 */
const createReadImages = (call: ReturnType<typeof createCall>) => {
  return Effect.fn('Studio.readImages')(function* (draftId: string) {
    const result = yield* call('compose_read', { draft_id: draftId });

    return Array.map(blocksOf(result, McpSchema.ImageContent), (image) => {
      return image.data;
    });
  });
};

/**
 * Saves the fixture's BFL key for the signed-in user, as the connection page does.
 */
const createConnect = (rpc: ReturnType<typeof rpcClients>) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* rpc();

      return yield* client.Connect({ key: TEST_KEY });
    }),
  ).pipe(Effect.orDie, Effect.asVoid);
};

/**
 * Calls a tool that must succeed.
 */
export type Tool = ReturnType<typeof createTool>;

/**
 * The ways a test calls Studio tools over MCP, and connects its BFL key over the pages' RPCs.
 */
export const toolCalls = (send: Send, rpc: ReturnType<typeof rpcClients>) => {
  const mcp = createMcp(send);
  const call = createCall(mcp);

  return { call, connect: createConnect(rpc), mcp, readImages: createReadImages(call), tool: createTool(call), toolError: createToolError(mcp) };
};

/**
 * The tool-calling operations of one fixture.
 */
export type ToolCalls = ReturnType<typeof toolCalls>;
