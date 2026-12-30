import type { EnginePlatform } from '#src/shared/model/engine-platform.ts';

/**
 * The programs of an Unreal Engine install the stage runs: the build script, the editor, which also
 * runs the game with `-game`, the editor's command-line build, which runs commandlets and tests,
 * and the engine's own Python with its MCP client (`Engine/Extras/AgentTools/mcp/mcp_smoke.py`),
 * which reaches the editor's MCP server; and the system they run on.
 */
export interface UnrealEngine {
  readonly buildScript: string;
  readonly editor: string;
  readonly editorCommandLine: string;
  readonly mcpClient: string;
  readonly platform: EnginePlatform;
  readonly python: string;
}
