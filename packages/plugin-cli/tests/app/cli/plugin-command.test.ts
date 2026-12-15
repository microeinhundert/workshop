import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, Predicate, String } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { pluginCommand } from '#src/app/cli/plugin-command.ts';
import { filesFixture, mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';
import { unreadableDirectory } from '#tests/helpers/unreadable-directory.ts';

/**
 * Runs the actual command tree with test arguments and platform services.
 */
const runPlugin = Command.runWith(pluginCommand, {
  version: '0.0.0',
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin CLI', (it) => {
  it.effect('validates a plugin and prints its confirmed identity once', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, ['plugin example 1.0.0 is valid (app app_example)']);
    });
  });

  it.effect('stages the plugin deliverable and prints what it copied', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'package.json': '{}',
      });

      const parent = yield* filesFixture({});
      const path = yield* Path.Path;
      yield* runPlugin(['stage', root, path.join(parent, 'stage')]);
      const lines = yield* TestConsole.logLines;

      assert.sameMembers([...lines], ['plugin.json', '.codex-plugin/plugin.json', '.app.json', 'skills/example/SKILL.md', 'skills/example/references/work.md']);
    });
  });

  it.effect('validates a portable plugin and names its MCP server', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, ['plugin example 1.0.0 is valid (MCP server images)']);
    });
  });

  it.effect('names every connection of a plugin that binds an app and declares MCP servers', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'mcp.json': {
          mcpServers: {
            images: {
              url: 'https://mcp.example.com',
            },
            search: {
              url: 'https://search.example.com',
            },
          },
        },
      });

      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, ['plugin example 1.0.0 is valid (app app_example; MCP servers images, search)']);
    });
  });

  it.effect('stages a portable plugin with its MCP servers and without the manifests it lacks', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      const parent = yield* filesFixture({});
      const path = yield* Path.Path;
      yield* runPlugin(['stage', root, path.join(parent, 'stage')]);
      const lines = yield* TestConsole.logLines;

      assert.sameMembers([...lines], ['plugin.json', 'mcp.json', 'skills/example/SKILL.md', 'skills/example/references/work.md']);
    });
  });

  it.effect('holds the skill named by --catalog-skill to the tool named by --catalog-tool', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const failure = yield* Effect.flip(runPlugin(['validate', '--catalog-skill', 'example', '--catalog-tool', 'stage_catalog', root]));
      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.strictEqual(failure.message, 'example/SKILL.md must defer to stage_catalog');
    });
  });

  it.effect('refuses a catalog skill without its catalog tool', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const failure = yield* Effect.flip(runPlugin(['validate', '--catalog-skill', 'example', root]));
      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.strictEqual(failure.message, '--catalog-skill and --catalog-tool name a catalog together: give both or neither');
    });
  });

  it.effect('renders the tagged validation diagnostic without reporting success', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.app.json': {
          apps: {},
        },
      });

      const failure = yield* Effect.flip(runPlugin(['validate', root]));
      assert.strictEqual(failure._tag, 'ValidationFailed');
      const lines = yield* TestConsole.logLines;
      const errors = yield* TestConsole.errorLines;
      assert.isTrue(Array.isReadonlyArrayEmpty(lines));
      assert.isTrue(
        Array.some(errors, (line) => {
          return Predicate.isString(line) && pipe(line, String.includes('.app.json binds no app for example'));
        }),
      );
    });
  });

  it.effect('fails the CLI when a directory cannot be inspected', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'blocked/broken.json': 'invalid',
      });

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const denied = unreadableDirectory(fileSystem, path.join(root, 'blocked'));
      const failure = yield* runPlugin(['validate', root]).pipe(Effect.provideService(FileSystem.FileSystem, denied), Effect.flip);
      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'PermissionDenied');
    });
  });

  it.effect('rejects missing arguments through the CLI help contract', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runPlugin(['validate']));
      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });
});
