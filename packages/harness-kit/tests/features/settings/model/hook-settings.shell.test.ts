import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@studio/effect-kit';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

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
 * Runs the command a project's settings run for `PreToolUse` through `sh`, as Claude Code runs a hook command, in the
 * given project with the given payload on its standard input.
 */
const runHookCommand = Effect.fn('runHookCommand')(function* (project: string, payload: Effect.Effect<string>) {
  const input = yield* payload;

  return yield* runProcess(
    ChildProcess.make('sh', ['-c', hookCommand(PROJECT_TARGET, 'PreToolUse')], {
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

layer(NodeServices.layer)('Hook settings in a shell', (it) => {
  it.effect('a project whose bin is not built gets a note and an allowed call instead of a blocked one', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const run = yield* runHookCommand(project, hookPayload('PreToolUse'));

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'harness-kit is not built, so its hooks do not run: install the dependencies with npm ci.\n', '']);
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
