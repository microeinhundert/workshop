import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Config, Effect, FileSystem, Function, Match, Option, Path, pipe, Schema, String } from 'effect';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import { EngineVersion } from '#src/shared/model/engine-version.ts';
import { EngineNotFound } from '#src/shared/model/stage-failures.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * Where the Epic Games Launcher installs Unreal Engine 5.9 on a Mac.
 */
const LAUNCHER_ENGINE_ROOT = '/Users/Shared/Epic Games/UE_5.9';

/**
 * Where the engine lists its installs on Linux, below the home folder: an installed build
 * unpacks into any folder, and its editor adds that folder here the first time it opens.
 */
const INSTALL_LIST = '.config/Epic/UnrealEngine/Install.ini';

/**
 * What the line of the install list that names a 5.9 install starts with.
 */
const LISTED_ENGINE = 'UE_5.9=';

/**
 * The variable that names the engine root where the engine is not found by itself.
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
 * The folder of the 5.9 install that the text of an install list names, none where it names none.
 */
const listedRoot = (list: string) => {
  return pipe(
    String.split(list, /\r?\n/u),
    Array.findFirst(String.startsWith(LISTED_ENGINE)),
    Option.map((line) => {
      return pipe(line, String.slice(LISTED_ENGINE.length), String.trim);
    }),
  );
};

/**
 * The folder of the 5.9 install the engine lists on Linux. Fails with
 * `EngineNotFound`, naming the list and the fix, where it lists none or cannot be read.
 */
const installedRoot = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = yield* Config.String('HOME');
  const file = path.join(home, INSTALL_LIST);

  const list = yield* absentWhenMissing(fileSystem.readFileString(file)).pipe(
    Effect.mapError((cause) => {
      return EngineNotFound.make({
        message: `${file}, the engine's list of its installs, could not be read: ${cause.message}. Make it readable, or set ${ENGINE_ROOT_VARIABLE} to the folder of a 5.9 install.`,
      });
    }),
  );

  return yield* Effect.fromOption(Option.flatMap(list, listedRoot), () => {
    return EngineNotFound.make({
      message: `${file} lists no Unreal Engine 5.9: unpack Epic's build of 5.9 for Linux and open its editor once, or set ${ENGINE_ROOT_VARIABLE} to the folder of a 5.9 install.`,
    });
  });
});

/**
 * The engine root where {@link ENGINE_ROOT_VARIABLE} names none.
 */
const defaultRoot = Effect.gen(function* () {
  const { name } = yield* HostPlatform;

  return yield* Match.value(name).pipe(Match.when('Linux', Function.constant(installedRoot)), Match.when('Mac', Function.constant(Effect.succeed(LAUNCHER_ENGINE_ROOT))), Match.exhaustive);
});

/**
 * The failure for an engine root that holds no Unreal Engine 5.9, naming why its version could not be read and the fix.
 */
const engineNotFound = (root: string, cause: { readonly message: string }) => {
  return EngineNotFound.make({
    message: `No Unreal Engine 5.9 in ${root} (${cause.message}): install 5.9 from Epic Games, or set ${ENGINE_ROOT_VARIABLE} to the folder of a 5.9 install.`,
  });
};

/**
 * The Unreal Engine 5.9 install at the engine root and the programs of it the stage runs. Fails with `EngineNotFound`
 * where the root holds no engine, or one of another version, read from its `Engine/Build/Build.version`.
 */
export const locateEngine = Effect.gen(function* () {
  const path = yield* Path.Path;
  const hostPlatform = yield* HostPlatform;
  const named = yield* Config.option(Config.String(ENGINE_ROOT_VARIABLE));

  const root = yield* Option.match(named, {
    onNone: Function.constant(defaultRoot),
    onSome: Effect.succeed,
  });

  yield* readEngineVersion(root).pipe(
    Effect.mapError((cause) => {
      return engineNotFound(root, cause);
    }),
  );

  const binaries = path.join(root, 'Engine/Binaries', hostPlatform.name);

  const engine: UnrealEngine = {
    buildScript: path.join(root, 'Engine/Build/BatchFiles', hostPlatform.name, 'Build.sh'),
    editor: path.join(binaries, hostPlatform.editor),
    editorCommandLine: path.join(binaries, 'UnrealEditor-Cmd'),
    mcpClient: path.join(root, 'Engine/Extras/AgentTools/mcp/mcp_smoke.py'),
    platform: hostPlatform,
    python: path.join(root, 'Engine/Binaries/ThirdParty/Python3/3.13', hostPlatform.name, 'bin/python3'),
  };

  return engine;
});
