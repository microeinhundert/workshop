import { temporaryDirectory } from '@microeinhundert/test-kit';

import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The `Build.version` of an Unreal Engine 5.9.0 install, as the launcher writes it.
 */
export const ENGINE_5_9_VERSION = {
  BranchName: '++UE5+Release-5.9',
  Changelist: 61_469_031,
  MajorVersion: 5,
  MinorVersion: 9,
  PatchVersion: 0,
};

/**
 * The programs of a stand-in engine that no test runs, for the run builders.
 */
export const STAND_IN_ENGINE: UnrealEngine = {
  buildScript: '/engine/Engine/Build/BatchFiles/Mac/Build.sh',
  editor: '/engine/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor',
  editorCommandLine: '/engine/Engine/Binaries/Mac/UnrealEditor-Cmd',
  mcpClient: '/engine/Engine/Extras/AgentTools/mcp/mcp_smoke.py',
  python: '/engine/Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3',
};

/**
 * A temporary engine root holding an install of Unreal Engine 5.9.
 */
export const engineRoot = temporaryDirectory({
  'Engine/Build/Build.version': ENGINE_5_9_VERSION,
});
