import { Effect } from 'effect';

import { OWNER } from './addresses.ts';
import { responseJson, type Send } from './transport.ts';
import { encodeJson, type WireArguments } from './wire.ts';

/**
 * BFL key the fixture connects with.
 */
export const TEST_KEY = 'bfl-test-private-key';

/**
 * Calls a JSON tool and succeeds with its status and parsed body, whatever the outcome.
 */
const createApi = (send: Send) => {
  return Effect.fn('Studio.api')(function* (name: string, args: WireArguments = {}, user: null | string = OWNER) {
    const response = yield* send('/api/tool', { body: { arguments: args, name }, user });
    const body = yield* responseJson(response);

    return { body, status: response.status };
  });
};

/**
 * Calls a tool that must succeed; the fixture dies loudly when setup is wrong.
 */
const createTool = (api: ReturnType<typeof createApi>) => {
  return Effect.fn('Studio.tool')(function* (name: string, args: WireArguments = {}, user: null | string = OWNER) {
    const response = yield* api(name, args, user);

    if (response.status !== 200) {
      const body = yield* encodeJson(response.body);

      return yield* Effect.die(`Fixture setup failed: ${response.status} ${body}`);
    }

    return response.body;
  });
};

/**
 * Sends one JSON-RPC message to the MCP endpoint and succeeds with its parsed reply.
 */
const createRpc = (send: Send) => {
  return Effect.fn('Studio.rpc')(function* (method: string, params: WireArguments = {}, user: null | string = OWNER) {
    const response = yield* send('/mcp', { body: { id: 1, jsonrpc: '2.0', method, params }, user });

    return yield* responseJson(response);
  });
};

/**
 * Calls a tool through MCP and succeeds with its result.
 */
const createCall = (rpc: ReturnType<typeof createRpc>) => {
  return Effect.fn('Studio.call')(function* (name: string, args: WireArguments = {}, user: null | string = OWNER) {
    const response = yield* rpc('tools/call', { arguments: args, name }, user);

    return response.result;
  });
};

/**
 * Saves the fixture's BFL key for the signed-in user.
 */
const createConnect = (send: Send) => {
  const connected = Effect.filterOrElse(
    send('/api/connect', { body: { key: TEST_KEY } }),
    (response) => {
      return response.ok;
    },
    () => {
      return Effect.die('Could not configure fixture credentials');
    },
  );

  return Effect.asVoid(connected);
};

/**
 * Calls a tool that must succeed.
 */
export type Tool = ReturnType<typeof createTool>;

/**
 * The ways a test calls Studio tools: over the JSON API, over MCP, and to connect its BFL key.
 */
export const toolCalls = (send: Send) => {
  const api = createApi(send);
  const rpc = createRpc(send);

  return { api, call: createCall(rpc), connect: createConnect(send), rpc, tool: createTool(api) };
};

/**
 * The tool-calling operations of one fixture.
 */
export type ToolCalls = ReturnType<typeof toolCalls>;
