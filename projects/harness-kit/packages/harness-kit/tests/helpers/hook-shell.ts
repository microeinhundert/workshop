import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookCommand, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';

/**
 * Runs the given hook command through `sh` in the given project with the given payload on its standard input, with
 * `CLAUDE_PROJECT_DIR` naming the project. The payload is a file the shell reads (`exec < file`), not a pipe the test
 * writes: a hook command that blocks a call without reading its input exits at once, so with a pipe the write races
 * the exit. The installed spawner swallows the broken pipe, so the race is not proven to be the flake of #1095; the
 * file only takes the scheduling out of the run.
 */
export const runCommand = Effect.fn('runCommand')(function* (project: string, payload: Effect.Effect<string>, command: string) {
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
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

/**
 * Runs the command a project's settings run for the event (`PreToolUse` unless named) through `sh`, as Claude Code runs
 * a hook command, in the given project with the given payload on its standard input.
 */
export const runHookCommand = Effect.fn('runHookCommand')(function* (project: string, payload: Effect.Effect<string>, event: HookEvent = 'PreToolUse') {
  return yield* runCommand(project, payload, hookCommand(PROJECT_TARGET, event));
});
