import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Inspectable, Option, Path, pipe, Schema, String } from 'effect';
import { CliError, Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { pluginCommand } from '#src/app/cli/plugin-command.ts';
import { JsonOutputSchema } from '#src/features/plugin/model/plugin-report.ts';
import { claudePluginFixture, mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';
import { unreadableDirectory } from '#tests/helpers/unreadable-directory.ts';

/**
 * Runs the actual command tree with test arguments and platform services.
 */
const runPlugin = Command.runWith(pluginCommand, {
  version: '0.0.0',
});

/**
 * Decodes what `--format json` prints.
 */
const decodeJsonOutput = Schema.decodeUnknownEffect(Schema.fromJsonString(JsonOutputSchema));

/**
 * A skill guide that no link reaches: a warning, which `--strict` turns into a failure.
 */
const UNREACHABLE_GUIDE = {
  'skills/example/references/orphan.md': '# Orphan',
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin CLI', (it) => {
  it.effect('names itself in its help', () => {
    return Effect.gen(function* () {
      yield* runPlugin(['--help']);
      const lines = yield* TestConsole.logLines;
      const help = pipe(lines, Array.map(Inspectable.toStringUnknown), Array.join('\n'));

      assert.include(help, 'agent-plugin <subcommand>');
      assert.notInclude(help, 'openai-plugin');
    });
  });

  it.effect('documents the --platform flag of validate', () => {
    return Effect.gen(function* () {
      yield* runPlugin(['validate', '--help']);
      const lines = yield* TestConsole.logLines;
      const help = pipe(lines, Array.map(Inspectable.toStringUnknown), Array.join('\n'));

      assert.include(help, '--platform');
    });
  });

  it.effect('documents the --platform flag of stage', () => {
    return Effect.gen(function* () {
      yield* runPlugin(['stage', '--help']);
      const lines = yield* TestConsole.logLines;
      const help = pipe(lines, Array.map(Inspectable.toStringUnknown), Array.join('\n'));

      assert.include(help, '--platform');
    });
  });

  it.effect('validates a bound plugin and prints its identity and surfaces', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;
      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(lines, ['chatgpt plugin example 1.0.0 is valid (skill example; app asdk_app_example)']);
      assert.deepStrictEqual(errors, []);
    });
  });

  it.effect('validates a portable plugin and names its MCP server', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, ['chatgpt plugin example 1.0.0 is valid (skill example; MCP server images)']);
    });
  });

  it.effect('validates several plugins and fails when one is invalid, after reporting all of them', () => {
    return Effect.gen(function* () {
      const valid = yield* pluginFixture();

      const invalid = yield* mcpPluginFixture({
        'mcp.json': '{invalid',
      });

      const failure = yield* Effect.flip(runPlugin(['validate', valid, invalid]));
      const lines = yield* TestConsole.logLines;
      const errors = yield* TestConsole.errorLines;

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.strictEqual(failure.message, '1 of 2 plugins invalid');
      assert.strictEqual(lines.length, 2);
      assert.match(Inspectable.toStringUnknown(lines[1]), /^chatgpt plugin example 1\.0\.0 is invalid \(\d+ errors?, 0 warnings\)$/u);
      assert.isTrue(Array.isReadonlyArrayNonEmpty(errors));
    });
  });

  it.effect('passes a plugin with a warning, and fails it under --strict', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture(UNREACHABLE_GUIDE);
      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;
      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(lines, ['chatgpt plugin example 1.0.0 is valid with 1 warning (skill example; app asdk_app_example)']);
      assert.strictEqual(errors.length, 1);
      assert.match(Inspectable.toStringUnknown(errors[0]), /^warning .*skills\/example\/references\/orphan\.md: .* \[[a-z_]+\]$/u);

      const failure = yield* Effect.flip(runPlugin(['validate', '--strict', root]));

      assert.strictEqual(failure.message, '1 of 1 plugin invalid');
    });
  });

  it.effect('prints one JSON document with every report under --format json', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture(UNREACHABLE_GUIDE);
      const failure = yield* Effect.flip(runPlugin(['validate', '--format', 'json', '--target', 'submission', root]));
      const lines = yield* TestConsole.logLines;
      const errors = yield* TestConsole.errorLines;

      assert.strictEqual(failure.message, '1 of 1 plugin invalid');
      assert.strictEqual(lines.length, 1);
      assert.isFalse(
        Array.some(errors, (line) => {
          return /^(error|warning) /u.test(Inspectable.toStringUnknown(line));
        }),
      );

      const output = yield* decodeJsonOutput(lines[0]);

      assert.strictEqual(output.target, 'submission');
      assert.isFalse(output.strict);
      assert.isFalse(output.valid);
      assert.strictEqual(output.plugins[0]?.folder, root);
      assert.deepStrictEqual(output.plugins[0]?.platform, Option.some('chatgpt'));
      assert.deepStrictEqual(output.plugins[0]?.components, [
        {
          kind: 'skills',
          names: ['example'],
        },
        {
          kind: 'mcpServers',
          names: [],
        },
        {
          kind: 'apps',
          names: ['asdk_app_example'],
        },
      ]);
    });
  });

  it.effect('stages the plugin deliverable and prints what it copied', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'package.json': '{}',
      });

      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      yield* runPlugin(['stage', root, path.join(parent, 'stage')]);
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, ['.app.json', '.codex-plugin/plugin.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md']);
    });
  });

  it.effect('holds the skill named by --catalog-skill to the tool named by --catalog-tool', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const failure = yield* Effect.flip(runPlugin(['validate', '--catalog-skill', 'example', '--catalog-tool', 'stage_catalog', root]));
      const errors = yield* TestConsole.errorLines;

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.isTrue(
        Array.some(errors, (line) => {
          return pipe(Inspectable.toStringUnknown(line), String.includes('stage_catalog'));
        }),
      );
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

  it.effect('fails the CLI when a directory cannot be read', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const denied = unreadableDirectory(fileSystem, path.join(root, 'skills'));
      const failure = yield* runPlugin(['validate', root]).pipe(Effect.provideService(FileSystem.FileSystem, denied), Effect.flip);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'PermissionDenied');
    });
  });

  it.effect('rejects missing arguments through the CLI help contract', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runPlugin(['validate']));

      deepStrictEqual(
        failure,
        CliError.ShowHelp.make({
          commandPath: ['agent-plugin', 'validate'],
          errors: [
            CliError.MissingArgument.make({
              argument: 'plugin',
            }),
          ],
        }),
      );
    });
  });

  it.effect('validates a Claude Code plugin and lists its components', () => {
    return Effect.gen(function* () {
      const root = yield* claudePluginFixture();
      yield* runPlugin(['validate', root]);
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, ['claude plugin example 1.0.0 is valid (skill example; command hello; MCP server images)']);
    });
  });

  it.effect('checks a Claude Code plugin as ChatGPT under --platform chatgpt', () => {
    return Effect.gen(function* () {
      const root = yield* claudePluginFixture();
      const failure = yield* Effect.flip(runPlugin(['validate', '--platform', 'chatgpt', root]));
      const lines = yield* TestConsole.logLines;

      assert.strictEqual(failure.message, '1 of 1 plugin invalid');
      assert.match(Inspectable.toStringUnknown(lines[0]), /^chatgpt plugin /u);
    });
  });

  it.effect('fails a folder with no manifest and says how to name the platform', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'README.md': 'x',
      });

      yield* Effect.flip(runPlugin(['validate', root]));
      const errors = yield* TestConsole.errorLines;

      assert.include(Inspectable.toStringUnknown(errors[0]), '[plugin_platform_unknown]');
      assert.include(Inspectable.toStringUnknown(errors[0]), '--platform');
    });
  });

  it.effect('stages a Claude Code plugin and prints what it copied', () => {
    return Effect.gen(function* () {
      const root = yield* claudePluginFixture();
      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      yield* runPlugin(['stage', root, path.join(parent, 'stage')]);
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, ['.claude-plugin/plugin.json', '.mcp.json', 'commands/hello.md', 'skills/example/SKILL.md', 'skills/example/references/work.md']);
    });
  });
});
