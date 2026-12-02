import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Function, Option, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

import { type HookEvent, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookCommand, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { freshBundledBin } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';

/**
 * How long a command that ignores its interruption may run on before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Runs the given hook command through `sh` in the given project with the given payload on its standard input.
 */
const runCommand = Effect.fn('runCommand')(function* (project: string, payload: Effect.Effect<string>, command: string) {
  const input = yield* payload;

  return yield* runProcess(
    ChildProcess.make('sh', ['-c', command], {
      cwd: project,
      env: {
        CLAUDE_PROJECT_DIR: project,
      },
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: Stream.encodeText(Stream.make(input)),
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

      const restoring = [
        'npm ci',
        ' npm ci ',
        'npm run -s build -w @microeinhundert/harness-kit',
        'npm run build --workspace @microeinhundert/harness-kit',
        'npm run build --workspace=@microeinhundert/harness-kit',
        'npm run build --filter=@microeinhundert/harness-kit',
        'npm run --silent build --prefix node_modules/@microeinhundert/harness-kit',
        'npm run build --prefix=node_modules/@microeinhundert/harness-kit',
      ];

      const others = [
        'git status',
        'npm ci && git push origin main',
        'npm run build; git push',
        'npm run lint',
        'npm run build',
        'npm run build -w @microeinhundert/harness-kit extra',
        'npm run build --prefix=x;touch marker',
        'npm run build --prefix x;touch marker',
        'npm run build -w $(touch marker)',
        'npm run build --workspace=$(touch marker)',
        'npm run build --filter=`touch marker`',
        'npm run build --filter `touch marker`',
        `npm run build\${IFS}-w\${IFS}@microeinhundert/harness-kit`,
        'npm ci\ntouch marker',
        'npm run build --prefix /any/dir',
        'npm run build --prefix=/any/dir',
        'npm run build -w @microeinhundert/studio-site',
        'npm run build --workspace=@microeinhundert/studio-site',
      ];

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
        Array.replicate([2, 'harness-kit is not built, so its guards cannot judge this call, which is blocked: install the dependencies with npm ci (or build the kit with npm run build -w @microeinhundert/harness-kit), which runs.\n'], others.length + 1),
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
});
