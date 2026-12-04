import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';

/**
 * A Node process that prints an answer on standard output and a warning on standard error.
 */
const answerWithWarning = ChildProcess.make('node', ['-e', "console.error('warning'); process.stdout.write('answer');"], {
  forceKillAfter: TOOL_SHUTDOWN_GRACE,
  stdin: 'ignore',
});

layer(NodeServices.layer)('Tool runs', (it) => {
  it.effect('keeps the standard output apart from what the tool printed on standard error', () => {
    return Effect.gen(function* () {
      const run = yield* runTool('node', answerWithWarning);

      assert.strictEqual(run.stdout, 'answer');
    });
  });

  it.effect('keeps everything the tool printed for a failure to show', () => {
    return Effect.gen(function* () {
      const run = yield* runTool('node', answerWithWarning);

      assert.include(run.output, 'warning');
      assert.include(run.output, 'answer');
    });
  });

  it.effect('fails with the signal and everything the tool printed when a signal stopped it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool(
          'node',
          ChildProcess.make('node', ['-e', "process.stdout.write('out ', () => process.stderr.write('err', () => process.kill(process.pid, 'SIGKILL')));"], {
            forceKillAfter: TOOL_SHUTDOWN_GRACE,
            stdin: 'ignore',
          }),
        ),
      );

      assert.strictEqual(failure.message, 'node was stopped by SIGKILL before it finished');
      assert.strictEqual(failure.output, 'out err');
    });
  });

  it.effect('fails naming the tool when it cannot be started at all', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool(
          'missing-tool',
          ChildProcess.make('browser-tests-missing-tool', [], {
            forceKillAfter: TOOL_SHUTDOWN_GRACE,
            stdin: 'ignore',
          }),
        ),
      );

      assert.include(failure.message, 'Could not run missing-tool');
      assert.strictEqual(failure.output, '');
    });
  });
});
