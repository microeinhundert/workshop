import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, FileSystem, Function, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { type HookEvent, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookCommand, pluginTarget, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { freshBundledBin } from '#tests/helpers/bundled-bin.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { NOT_RESTORING_COMMANDS, RESTORING_COMMANDS } from '#tests/helpers/restore-commands.ts';

/**
 * How long a command that ignores its interruption may run on before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Runs the given hook command through `sh` in the given project with the given payload on its standard input. The
 * payload is a file the shell reads (`exec < file`), not a pipe the test writes: a hook command that blocks a call
 * without reading its input exits at once, so with a pipe the write races the exit. The installed spawner swallows the
 * broken pipe, so the race is not proven to be the flake of #1095; the file only takes the scheduling out of the run.
 */
const runCommand = Effect.fn('runCommand')(function* (project: string, payload: Effect.Effect<string>, command: string) {
  const path = yield* Path.Path;
  const input = yield* payload;

  const folder = yield* temporaryDirectory({
    'payload.json': input,
  });

  return yield* runProcess(
    ChildProcess.make('sh', ['-c', `exec < "${path.join(folder, 'payload.json')}"; ${command}`], {
      cwd: project,
      env: {
        CLAUDE_PROJECT_DIR: project,
      },
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
});

/**
 * Runs the command a project's settings run for the event (`PreToolUse` unless named) through `sh`, as Claude Code runs
 * a hook command, in the given project with the given payload on its standard input.
 */
const runHookCommand = Effect.fn('runHookCommand')(function* (project: string, payload: Effect.Effect<string>, event: HookEvent = 'PreToolUse') {
  return yield* runCommand(project, payload, hookCommand(PROJECT_TARGET, event));
});

/**
 * A `PreToolUse` call of the given MCP tool.
 */
const mcpCall = (toolName: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse('true'),
    toolInput: {
      command: Option.none(),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: {
        query: 'codeGraphRule',
      },
    },
    toolName,
  });
};

/**
 * A `PreToolUse` call of `Edit` on the given file.
 */
const editBefore = (file: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse('true'),
    toolInput: {
      command: Option.none(),
      filePath: Option.some(file),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Edit',
  });
};

layer(NodeServices.layer)('Hook settings in a shell', (it) => {
  it.effect('a project whose bin is not built gets a note and goes on at a session start and after a tool call', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const events: readonly HookEvent[] = ['SessionStart', 'PostToolUse'];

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
        Array.map(events, Function.constant([0, 'harness-kit is not built, so its hooks do not run: install the dependencies with npm ci.\n', ''])),
      );
    });
  });

  it.effect('a project whose bin is not built blocks a tool call, the install and the build that restore the bin excepted', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const restoring = RESTORING_COMMANDS;
      const others = NOT_RESTORING_COMMANDS;

      const allowed = yield* Effect.forEach(
        restoring,
        (command) => {
          return runHookCommand(project, hookPayloadOf(preToolUse(command)));
        },
        {
          concurrency: 1,
        },
      );

      const blocked = yield* Effect.forEach(
        others,
        (command) => {
          return runHookCommand(project, hookPayloadOf(preToolUse(command)));
        },
        {
          concurrency: 1,
        },
      );

      const edit = yield* runHookCommand(project, hookPayloadOf(editBefore(`${project}/a.ts`)));

      assert.deepStrictEqual(
        Array.map(allowed, (run) => {
          return run.exitCode;
        }),
        Array.map(restoring, Function.constant(0)),
      );
      assert.deepStrictEqual(
        Array.map(Array.append(blocked, edit), (run) => {
          return [run.exitCode, run.stderr];
        }),
        Array.replicate(
          [
            2,
            'harness-kit is not built, so its guards cannot judge this call, which is blocked: run npm ci (or npm run build -w @microeinhundert/harness-kit) alone, from the project root, with no cd, &&, pipe or redirection; the Read, Grep and Glob tools still work. If an install or a build is running (in this checkout, by another agent too), it is the cause: wait for it to finish and retry, and this call will pass once the bin is back.\n',
          ],
          others.length + 1,
        ),
      );
    });
  });

  it.effect("a plugin whose bin is not built lets through only the install aimed at the plugin's folder, and names it", () => {
    return Effect.gen(function* () {
      const plugin = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const runs = yield* Effect.forEach(
        ['git status', 'npm ci', `npm ci --prefix ${plugin}`, `npm ci --prefix=${plugin}`],
        (command) => {
          return runCommand(plugin, hookPayloadOf(preToolUse(command)), `CLAUDE_PLUGIN_ROOT="${plugin}"; export CLAUDE_PLUGIN_ROOT; ${hookCommand(pluginTarget('harness.config.ts'), 'PreToolUse')}`);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(runs, (run) => {
          return run.exitCode;
        }),
        [2, 2, 0, 0],
      );

      assert.strictEqual(
        runs[0]?.stderr,
        `harness-kit is not built, so its guards cannot judge this call, which is blocked: run npm ci --prefix ${plugin} alone, with no cd, &&, pipe or redirection; the Read, Grep and Glob tools still work. If an install or a build is running (in this checkout, by another agent too), it is the cause: wait for it to finish and retry, and this call will pass once the bin is back.\n`,
      );
    });
  });

  it.effect('a project whose bin is not built lets through a call of a tool only fail-open Policies run for, and no other', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const command = hookCommand(PROJECT_TARGET, 'PreToolUse', ['mcp__codegraph__codegraph_explore']);
      const unguarded = yield* runCommand(project, hookPayloadOf(mcpCall('mcp__codegraph__codegraph_explore')), command);
      const guarded = yield* runCommand(project, hookPayloadOf(mcpCall('mcp__tracker__create')), command);
      const bash = yield* runCommand(project, hookPayloadOf(preToolUse('git status')), command);
      const unlisted = yield* runHookCommand(project, hookPayloadOf(mcpCall('mcp__codegraph__codegraph_explore')));

      assert.deepStrictEqual(
        Array.map([unguarded, guarded, bash, unlisted], (run) => {
          return run.exitCode;
        }),
        [0, 2, 2, 2],
      );
    });
  });

  it.effect('a project whose configured runtime is missing refuses a tool call, names the runtime and the install command, and only notes it elsewhere', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const target = {
        ...PROJECT_TARGET,
        runtime: '$CLAUDE_PROJECT_DIR/missing/node',
      };

      const guard = yield* runCommand(project, hookPayloadOf(preToolUse('npm ci')), hookCommand(target, 'PreToolUse'));
      const stop = yield* runCommand(project, hookPayload('Stop'), hookCommand(target, 'Stop'));

      assert.strictEqual(guard.exitCode, 2);
      assert.include(guard.stderr, `${project}/missing/node is missing`);
      assert.include(guard.stderr, 'npm ci');
      assert.strictEqual(stop.exitCode, 0);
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

  it.effect('a project whose bin is built but cannot load its configuration lets the install that repairs a stale kit through, and nothing that writes', () => {
    return Effect.gen(function* () {
      yield* freshBundledBin;

      const project = yield* configProject({
        'harness.config.ts': "throw new Error('written for another version of the kit');\n",
      });

      const install = yield* runHookCommand(project, hookPayloadOf(bashIn('npm ci', project)));
      const write = yield* runHookCommand(project, hookPayloadOf(bashIn('touch marker', project)));

      assert.deepStrictEqual([install.exitCode, write.exitCode], [0, 2]);
      assert.include(write.stderr, '`npm ci` or `npm run build -w @microeinhundert/harness-kit`');
    });
  });
});
