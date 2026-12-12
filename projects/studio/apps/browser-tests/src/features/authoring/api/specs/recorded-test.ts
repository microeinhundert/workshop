import { test } from '@playwright/test';
import { Duration, Effect } from 'effect';

import { toolCallRequest } from '#src/features/authoring/api/specs/tool-call-request.ts';

/**
 * How long a state stays on screen, so a viewer of the recording can read it.
 */
const REST_TIME = Duration.millis(1200);

/**
 * Version of the Model Context Protocol the Site's tools are called with.
 */
const MCP_PROTOCOL_VERSION = '2026-07-28';

/**
 * What a recorded case can do besides driving the page.
 */
interface RecordedCase {
  /**
   * Calls one MCP tool of the Site as the signed-in user, with its arguments as JSON text (`JSON.stringify({...})`),
   * and returns the text of the reply. A spec seeds state of its own with it, through the app's own write path.
   */
  readonly callTool: (name: string, argumentsJson?: string) => Promise<string>;
  /**
   * Holds the current state of the page on screen before the next step.
   */
  readonly rest: () => Promise<void>;
}

/**
 * Playwright's `test` for recorded cases: `rest` holds a state on screen between steps, the final state of a case
 * rests before the recording ends, and `callTool` reaches the Site's tools.
 */
export const recordedTest = test.extend<RecordedCase>({
  callTool: async ({ page }, use) => {
    /**
     * Posts one `tools/call` request to the Site's MCP endpoint with the page's sign-in.
     */
    const callTool: RecordedCase['callTool'] = async (name, argumentsJson = '{}') => {
      const body = await Effect.runPromise(
        toolCallRequest({
          argumentsJson,
          name,
          protocolVersion: MCP_PROTOCOL_VERSION,
        }),
      );

      const response = await page.request.post('/mcp', {
        data: body,
        headers: {
          accept: 'application/json, text/event-stream',
          'content-type': 'application/json',
          'mcp-method': 'tools/call',
          'mcp-name': name,
          'mcp-protocol-version': MCP_PROTOCOL_VERSION,
        },
      });

      return await response.text();
    };

    await use(callTool);
  },
  rest: async ({ page }, use) => {
    /**
     * Holds the page as it is for the rest time.
     */
    const rest = async () => {
      await page.waitForTimeout(Duration.toMillis(REST_TIME));
    };

    await use(rest);
    await rest();
  },
});
