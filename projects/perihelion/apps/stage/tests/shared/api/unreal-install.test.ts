import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { mistypedAt } from '@microeinhundert/perihelion-remote-control/testing';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Path, Schema } from 'effect';

import { locateEngine } from '#src/shared/api/unreal-install.ts';
import { EngineNotFound } from '#src/shared/model/stage-failures.ts';
import { ENGINE_5_9_VERSION, engineRoot } from '#tests/helpers/stage-fixtures.ts';

/**
 * {@link locateEngine} with `UNREAL_ENGINE_ROOT` set to a folder.
 */
const locateEngineAt = (root: string) => {
  return locateEngine.pipe(
    withEnvironment({
      UNREAL_ENGINE_ROOT: root,
    }),
  );
};

layer(NodeServices.layer)('Locating the engine', (it) => {
  it.effect('finds the programs of the 5.9 install that UNREAL_ENGINE_ROOT names', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* engineRoot;
      const engine = yield* locateEngineAt(root);

      assert.deepStrictEqual(engine, {
        buildScript: path.join(root, 'Engine/Build/BatchFiles/Mac/Build.sh'),
        editor: path.join(root, 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'),
        editorCommandLine: path.join(root, 'Engine/Binaries/Mac/UnrealEditor-Cmd'),
        mcpClient: path.join(root, 'Engine/Extras/AgentTools/mcp/mcp_smoke.py'),
        python: path.join(root, 'Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3'),
      });
    });
  });

  it.effect('refuses an install of another version, naming the folder, the version it holds and the fix', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'Engine/Build/Build.version': {
          ...ENGINE_5_9_VERSION,
          MinorVersion: 8,
        },
      });

      const failure = yield* Effect.flip(locateEngineAt(root));

      deepStrictEqual(
        failure,
        EngineNotFound.make({
          message: `No Unreal Engine 5.9 in ${root} (${mistypedAt(['MinorVersion'], Schema.Literal(9).ast)}): install 5.9 with the Epic Games Launcher, or set UNREAL_ENGINE_ROOT to the folder of a 5.9 install.`,
        }),
      );
    });
  });

  it.effect('refuses a folder that holds no engine, naming the file it did not find', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const failure = yield* Effect.flip(locateEngineAt(root));

      deepStrictEqual(
        failure,
        EngineNotFound.make({
          message: `No Unreal Engine 5.9 in ${root} (NotFound: FileSystem.readFile (${root}/Engine/Build/Build.version)): install 5.9 with the Epic Games Launcher, or set UNREAL_ENGINE_ROOT to the folder of a 5.9 install.`,
        }),
      );
    });
  });
});
