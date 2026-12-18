import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookCommand, pluginTarget, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { freshBundledBin } from '#tests/helpers/bundled-bin.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { runCommand, runHookCommand } from '#tests/helpers/hook-shell.ts';

layer(NodeServices.layer)('Hook settings in a shell', (it) => {
  it.effect('a project whose bin is not built gets a note and goes on, on every event, a tool call included', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const events: readonly HookEvent[] = ['SessionStart', 'PreToolUse', 'PostToolUse', 'Stop'];

      const runs = yield* Effect.forEach(
        events,
        (event) => {
          return runHookCommand(project, hookPayload(event), event);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(runs, (run) => {
          return [run.exitCode, run.stdout, run.stderr];
        }),
        Array.map(events, Function.constant([0, `harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix ${project}.\n`, ''])),
      );
    });
  });

  it.effect("a plugin whose bin is not built names the install aimed at the plugin's folder and lets the call through", () => {
    return Effect.gen(function* () {
      const plugin = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const run = yield* runCommand(plugin, hookPayloadOf(preToolUse('git push')), `CLAUDE_PLUGIN_ROOT="${plugin}"; export CLAUDE_PLUGIN_ROOT; ${hookCommand(pluginTarget('harness.config.ts'), 'PreToolUse')}`);

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, `harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix ${plugin}.\n`]);
    });
  });

  it.effect('a project whose configured runtime is missing names the runtime and the install command and lets the call through', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const target = {
        ...PROJECT_TARGET,
        runtime: '$CLAUDE_PROJECT_DIR/missing/node',
      };

      const call = yield* runCommand(project, hookPayloadOf(preToolUse('npm ci')), hookCommand(target, 'PreToolUse'));
      const stop = yield* runCommand(project, hookPayload('Stop'), hookCommand(target, 'Stop'));

      assert.deepStrictEqual([call.exitCode, stop.exitCode], [0, 0]);
      assert.include(call.stdout, `${project}/missing/node is missing`);
      assert.include(call.stdout, `npm ci --prefix ${project}`);
      assert.include(stop.stdout, `${project}/missing/node is missing`);
    });
  });

  it.effect('a project whose bin is built runs it with the configured runtime', () => {
    return Effect.gen(function* () {
      yield* freshBundledBin;

      const fileSystem = yield* FileSystem.FileSystem;

      const project = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
        'node-wrapper': '#!/bin/sh\nexec node "$@"\n',
      });

      yield* fileSystem.chmod(`${project}/node-wrapper`, 0o755);

      const target = {
        ...PROJECT_TARGET,
        runtime: '$CLAUDE_PROJECT_DIR/node-wrapper',
      };

      const run = yield* runCommand(project, hookPayloadOf(preToolUse('git push')), hookCommand(target, 'PreToolUse'));

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'Pushing is not allowed here.');
    });
  });

  it.effect('a project whose bin is built runs it, which blocks what its configuration refuses', () => {
    return Effect.gen(function* () {
      yield* freshBundledBin;

      const project = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const run = yield* runHookCommand(project, hookPayloadOf(preToolUse('git push')));

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'Pushing is not allowed here.');
    });
  });

  it.effect('a project whose bin is built but cannot load its configuration lets every tool call through', () => {
    return Effect.gen(function* () {
      yield* freshBundledBin;

      const project = yield* configProject({
        'harness.config.ts': "throw new Error('written for another version of the kit');\n",
      });

      const write = yield* runHookCommand(project, hookPayloadOf(bashIn('touch marker', project)));

      assert.deepStrictEqual([write.exitCode, write.stderr], [0, '']);
    });
  });

  it.effect('a bin that crashes is a broken hook, whose exit code the entry passes on, and blocks nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      yield* fileSystem.makeDirectory(`${project}/node_modules/@microeinhundert/harness-kit/dist`, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(`${project}/node_modules/@microeinhundert/harness-kit/dist/cli.mjs`, "throw new Error('broken bundle');\n");

      const run = yield* runHookCommand(project, hookPayloadOf(preToolUse('git push')));

      assert.strictEqual(run.exitCode, 1);
      assert.include(run.stderr, 'broken bundle');
    });
  });
});
