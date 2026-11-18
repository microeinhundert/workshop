import { OWNER } from './addresses.ts';
import type { Send } from './transport.ts';
import { encodeJson, type WireArguments } from './wire.ts';

/**
 * Status and parsed body of a JSON tool call.
 */
export interface ToolResponse {
  readonly body: any;
  readonly status: number;
}

/**
 * BFL key the fixture connects with.
 */
export const TEST_KEY = 'bfl-test-private-key';

/**
 * Calls a JSON tool and returns its status and body, whatever the outcome.
 */
const createApi = (send: Send) => {
  return async (name: string, args: WireArguments = {}, user: null | string = OWNER): Promise<ToolResponse> => {
    const response = await send('/api/tool', { body: { arguments: args, name }, user });

    return { body: await response.json(), status: response.status };
  };
};

/**
 * Calls a tool that must succeed; the fixture fails loudly when setup is wrong.
 */
const createTool = (api: ReturnType<typeof createApi>) => {
  return async (name: string, args: WireArguments = {}, user = OWNER): Promise<any> => {
    const response = await api(name, args, user);

    if (response.status !== 200) {
      throw new Error(`Fixture setup failed: ${response.status} ${encodeJson(response.body)}`);
    }

    return response.body;
  };
};

/**
 * Sends one JSON-RPC message to the MCP endpoint.
 */
const createRpc = (send: Send) => {
  return async (method: string, params: WireArguments = {}, user: null | string = OWNER): Promise<any> => {
    const response = await send('/mcp', { body: { id: 1, jsonrpc: '2.0', method, params }, user });

    return await response.json();
  };
};

/**
 * Calls a tool through MCP and returns its result.
 */
const createCall = (rpc: ReturnType<typeof createRpc>) => {
  return async (name: string, args: WireArguments = {}, user: null | string = OWNER): Promise<any> => {
    const response = await rpc('tools/call', { arguments: args, name }, user);

    return response.result;
  };
};

/**
 * Saves the fixture's BFL key for the signed-in user.
 */
const createConnect = (send: Send) => {
  return async (): Promise<void> => {
    const response = await send('/api/connect', { body: { key: TEST_KEY } });

    if (!response.ok) {
      throw new Error('Could not configure fixture credentials');
    }
  };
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
