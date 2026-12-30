import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { mistypedAt, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Path, Schema } from 'effect';

import { locateEngine } from '#src/shared/api/unreal-install.ts';
import { type EnginePlatform, LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { EngineNotFound } from '#src/shared/model/stage-failures.ts';
import { onPlatform } from '#tests/helpers/on-platform.ts';
import { ENGINE_5_9_VERSION, engineRoot } from '#tests/helpers/stand-in-engine.ts';

/**
 * {@link locateEngine} on Linux in a home folder, with no other word on where the engine is.
 */
const locateEngineFrom = (home: string) => {
  return locateEngine.pipe(
    onPlatform(LINUX),
    withEnvironment({
      HOME: home,
    }),
  );
};

/**
 * {@link locateEngine} with `UNREAL_ENGINE_ROOT` set to a folder, on a Mac where no other system is named.
 */
const locateEngineAt = (root: string, platform: EnginePlatform = MAC) => {
  return locateEngine.pipe(
    onPlatform(platform),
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
        platform: MAC,
        python: path.join(root, 'Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3'),
      });
    });
  });

  it.effect('finds the programs of an install for Linux', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* engineRoot;
      const engine = yield* locateEngineAt(root, LINUX);

      assert.deepStrictEqual(engine, {
        buildScript: path.join(root, 'Engine/Build/BatchFiles/Linux/Build.sh'),
        editor: path.join(root, 'Engine/Binaries/Linux/UnrealEditor'),
        editorCommandLine: path.join(root, 'Engine/Binaries/Linux/UnrealEditor-Cmd'),
        mcpClient: path.join(root, 'Engine/Extras/AgentTools/mcp/mcp_smoke.py'),
        platform: LINUX,
        python: path.join(root, 'Engine/Binaries/ThirdParty/Python3/3.13/Linux/bin/python3'),
      });
    });
  });

  it.effect('finds on Linux the 5.9 install the engine itself lists, among others', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* engineRoot;

      const home = yield* temporaryDirectory({
        '.config/Epic/UnrealEngine/Install.ini': `[Installations]\nUE_5.8=/nowhere\nUE_5.9=${root}\n`,
      });

      const { editor } = yield* locateEngineFrom(home);

      assert.strictEqual(editor, path.join(root, 'Engine/Binaries/Linux/UnrealEditor'));
    });
  });

  it.effect.each([
    {
      files: {},
      title: 'has no list',
    },
    {
      files: {
        '.config/Epic/UnrealEngine/Install.ini': '[Installations]\nUE_5.8=/nowhere\n',
      },
      title: 'lists another version alone',
    },
  ])('names the list and the fix on Linux where the engine $title', ({ files }) => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory(files);
      const failure = yield* Effect.flip(locateEngineFrom(home));

      assert.instanceOf(failure, EngineNotFound);
      assert.include(failure.message, `${home}/.config/Epic/UnrealEngine/Install.ini lists no Unreal Engine 5.9`);
      assert.include(failure.message, 'UNREAL_ENGINE_ROOT');
    });
  });

  it.effect('says that the list cannot be read on Linux, and not that it lists no engine', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory({
        '.config/Epic/UnrealEngine/Install.ini/folder.txt': '',
      });

      const failure = yield* Effect.flip(locateEngineFrom(home));

      assert.instanceOf(failure, EngineNotFound);
      assert.include(failure.message, `${home}/.config/Epic/UnrealEngine/Install.ini, the engine's list of its installs, could not be read`);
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
          message: `No Unreal Engine 5.9 in ${root} (${mistypedAt(['MinorVersion'], Schema.Literal(9).ast)}): install 5.9 from Epic Games, or set UNREAL_ENGINE_ROOT to the folder of a 5.9 install.`,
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
          message: `No Unreal Engine 5.9 in ${root} (NotFound: FileSystem.readFile (${root}/Engine/Build/Build.version)): install 5.9 from Epic Games, or set UNREAL_ENGINE_ROOT to the folder of a 5.9 install.`,
        }),
      );
    });
  });
});
