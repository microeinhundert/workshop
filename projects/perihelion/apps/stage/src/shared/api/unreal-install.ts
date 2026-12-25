import { Config, Effect, FileSystem, Path, Schema } from 'effect';

import { EngineVersion } from '#src/shared/model/engine-version.ts';
import { EngineNotFound } from '#src/shared/model/stage-failures.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * Where the Epic Games Launcher installs Unreal Engine 5.9 on a Mac.
 */
const LAUNCHER_ENGINE_ROOT = '/Users/Shared/Epic Games/UE_5.9';

/**
 * The variable that names the engine root where it is not the launcher's folder.
 */
const ENGINE_ROOT_VARIABLE = 'UNREAL_ENGINE_ROOT';

/**
 * Decodes the text of `Build.version`.
 */
const decodeEngineVersion = Schema.decodeEffect(EngineVersion);

/**
 * The version of the engine at a root, read from its `Engine/Build/Build.version`.
 */
const readEngineVersion = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, 'Engine/Build/Build.version'));

  return yield* decodeEngineVersion(text);
});

/**
 * The failure for an engine root that holds no Unreal Engine 5.9, naming why its version could not be read and the fix.
 */
const engineNotFound = (root: string, cause: { readonly message: string }) => {
  return EngineNotFound.make({
    message: `No Unreal Engine 5.9 in ${root} (${cause.message}): install 5.9 with the Epic Games Launcher, or set ${ENGINE_ROOT_VARIABLE} to the folder of a 5.9 install.`,
  });
};

/**
 * The Unreal Engine 5.9 install at the engine root and the programs of it the stage runs. Fails with `EngineNotFound`
 * where the root holds no engine, or one of another version, read from its `Engine/Build/Build.version`.
 */
export const locateEngine = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* Config.String(ENGINE_ROOT_VARIABLE).pipe(Config.withDefault(LAUNCHER_ENGINE_ROOT));

  yield* readEngineVersion(root).pipe(
    Effect.mapError((cause) => {
      return engineNotFound(root, cause);
    }),
  );

  const binaries = path.join(root, 'Engine/Binaries/Mac');

  const engine: UnrealEngine = {
    buildScript: path.join(root, 'Engine/Build/BatchFiles/Mac/Build.sh'),
    editor: path.join(binaries, 'UnrealEditor.app/Contents/MacOS/UnrealEditor'),
    editorCommandLine: path.join(binaries, 'UnrealEditor-Cmd'),
    mcpClient: path.join(root, 'Engine/Extras/AgentTools/mcp/mcp_smoke.py'),
    python: path.join(root, 'Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3'),
  };

  return engine;
});
