import { Effect, Option, Record, type Schema } from 'effect';

import { UnknownToolError } from '@/app/http/errors';
import { TOOL_OPERATIONS, type ToolResult } from '@/app/mcp/tool-operations';
import type { StudioRequirements } from '@/app/studio-service';
import { measureToolCall } from '@/shared/lib/observability';
import type { StudioFailure } from '@/shared/model/errors';

/**
 * The operations by name as the Studio API looks them up: any name may be requested, and only the tools'
 * own names are found.
 */
const OPERATIONS_BY_NAME: Record.ReadonlyRecord<string, { readonly invoke: (input: Schema.JsonObject) => Effect.Effect<ToolResult, StudioFailure, StudioRequirements> }> = TOOL_OPERATIONS;

/**
 * Invokes a tool by name for the Studio API and measures it on the tool metrics; unknown names, including
 * inherited object keys such as `toString`, fail with `UnknownToolError`.
 */
export const invokeTool = Effect.fn('Mcp.invoke')(function* (name: string, input: Schema.JsonObject = {}) {
  const operation = Record.get(OPERATIONS_BY_NAME, name);

  if (Option.isNone(operation)) {
    return yield* UnknownToolError.make({ message: 'Unknown tool' });
  }

  return yield* measureToolCall(name, operation.value.invoke(input));
});
