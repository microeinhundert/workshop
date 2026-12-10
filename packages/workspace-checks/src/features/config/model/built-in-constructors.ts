import { MCP_PARITY } from '#src/features/agents/lib/mcp-parity.ts';
import type { CheckConstructor } from '#src/features/config/model/check-constructor.ts';
import { VITE_PLUS_PINS } from '#src/features/workspace/lib/vite-plus-pins.ts';

/**
 * The package's own Check constructors, which an entry's `use` names.
 */
export const BUILT_IN_CONSTRUCTORS = [MCP_PARITY, VITE_PLUS_PINS] as const satisfies readonly CheckConstructor[];
