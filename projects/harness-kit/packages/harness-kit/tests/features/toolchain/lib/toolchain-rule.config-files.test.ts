import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Function, Option, Path, type Schema } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { extendingPolicies, extendingProject } from '#tests/helpers/extending-project.ts';
import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin node's major to the given file, with the given extra fields of the pin.
 */
const nodePin = (file: string, extra: { readonly [Name in string]: Schema.Json } = {}): Schema.Json => {
  return {
    pins: [
      {
        expectFromFile: file,
        match: 'major',
        name: 'node',
        versionCommand: ['node', '-v'],
        ...extra,
      },
    ],
  };
};

/**
 * A toolchain entry of the given id that pins node to the given file.
 */
const nodeEntry = (id: string, file: string) => {
  return {
    id,
    options: nodePin(file),
    use: 'toolchain',
  };
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR with a pin file relative to its configuration', (it) => {
  it.effect('reads a ./ file from the folder of the configuration, not the repository', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const cwd = yield* repository(Option.none());

      const configFolder = yield* temporaryDirectory({
        'versions/node.txt': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const context = yield* toolchainStart(nodePin('./versions/node.txt'), {
        configFolder,
        cwd,
        tools,
      });

      assert.include(context, `node 20.9.0 is installed, but ${path.join(configFolder, 'versions/node.txt')} pins node 24.`);
    });
  });

  it.effect('takes the version from the first group of the pattern, and adds nothing when the pattern finds none', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const configFolder = yield* temporaryDirectory({
        'versions.txt': 'npm 10.2.0\nnode 24.1.0\n',
      });

      const tools = yield* toolFolder({
        node: 'v24.9.0',
      });

      const matching = yield* toolchainStart(
        nodePin('./versions.txt', {
          pattern: '^node (\\S+)',
        }),
        {
          configFolder,
          cwd,
          tools,
        },
      );

      const mismatching = yield* toolchainStart(
        nodePin('./versions.txt', {
          pattern: '^npm (\\S+)',
        }),
        {
          configFolder,
          cwd,
          tools,
        },
      );

      const unmatched = yield* toolchainStart(
        nodePin('./versions.txt', {
          pattern: '^ruby (\\S+)',
        }),
        {
          configFolder,
          cwd,
          tools,
        },
      );

      assert.strictEqual(matching, '');
      assert.include(mismatching, 'node 24.9.0 is installed, but');
      assert.include(mismatching, 'pins node 10.2.0.');
      assert.strictEqual(unmatched, '');
    });
  });

  it.effect('still looks a name without ./ up from the session’s folder', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const configFolder = yield* temporaryDirectory({
        '.nvmrc': '20\n',
      });

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const context = yield* toolchainStart(nodePin('.nvmrc'), {
        configFolder,
        cwd,
        tools,
      });

      assert.include(context, 'node 20.9.0 is installed, but');
      assert.include(context, 'pins node 24.');
    });
  });

  it.effect('reads each pin from the folder of the configuration that declares it, a central one from the central folder', () => {
    return Effect.gen(function* () {
      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const project = yield* extendingProject({
        central: {
          files: {
            'versions/node.txt': '24\n',
          },
          policies: [nodeEntry('central-node', './versions/node.txt')],
        },
        local: {
          files: {
            'versions/node.txt': '20\n',
          },
          policies: [nodeEntry('local-node', './versions/node.txt')],
        },
      });

      const path = yield* Path.Path;

      const list = yield* extendingPolicies(project, {
        PATH: tools,
      });

      const verdict = yield* dispatchHook(list.policies, sessionStartIn(project.root));
      const context = Option.getOrElse(verdict.context, Function.constant(''));

      assert.include(context, `node 20.9.0 is installed, but ${path.join(project.central, 'versions/node.txt')} pins node 24.`);
      assert.notInclude(context, path.join(project.root, 'versions/node.txt'));
    });
  });
});
