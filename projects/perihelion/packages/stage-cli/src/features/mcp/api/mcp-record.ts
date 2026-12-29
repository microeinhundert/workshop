import { Effect } from 'effect';

import { McpRecordUnreadable } from '#src/features/mcp/model/mcp-failures.ts';
import { McpRecord } from '#src/features/mcp/model/mcp-record.ts';
import { engineOutputReader } from '#src/shared/api/engine-output.ts';

/**
 * Reads the record the engine's MCP client writes as `mcp.json` into the folder it is given.
 */
const readRecord = engineOutputReader('mcp.json', McpRecord);

/**
 * The record the engine's MCP client wrote as `mcp.json` into a folder. Fails with `McpRecordUnreadable`, naming the
 * folder and the cause, where there is none or it holds no call.
 */
export const readMcpRecord = Effect.fn('readMcpRecord')(
  function* (folder: string) {
    return yield* readRecord(folder);
  },
  (effect, folder) => {
    return Effect.mapError(effect, (cause) => {
      return McpRecordUnreadable.make({
        message: `The MCP client left no readable record of the call in ${folder}: ${cause.message}`,
      });
    });
  },
);
