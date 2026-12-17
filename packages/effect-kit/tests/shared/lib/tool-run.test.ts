import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { CliError } from 'effect/cli';
import { ChildProcess } from 'effect/process';

import { ToolFailed } from '#src/shared/lib/tool-failures.ts';
import { runTool } from '#src/shared/lib/tool-run.ts';

/**
 * A deadline no case reaches, for a tool that ends by itself.
 */
const LONG_ENOUGH = Duration.seconds(30);

/**
 * A Node process that prints an answer on standard output and a warning on standard error.
 */
const answerWithWarning = ChildProcess.make('node', ['-e', "console.error('warning'); process.stdout.write('answer');"], {
  forceKillAfter: PROCESS_GRACE,
  stdin: 'ignore',
});

// A live clock, since a timeout never fires on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Tool runs', (it) => {
  it.effect('keeps the standard output apart from what the tool printed on standard error', () => {
    return Effect.gen(function* () {
      const run = yield* runTool('node', answerWithWarning, LONG_ENOUGH);

      assert.strictEqual(run.stdout, 'answer');
    });
  });

  it.effect('keeps everything the tool printed for a failure to show', () => {
    return Effect.gen(function* () {
      const run = yield* runTool('node', answerWithWarning, LONG_ENOUGH);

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
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
          LONG_ENOUGH,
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
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
          LONG_ENOUGH,
        ),
      );

      assert.include(failure.message, 'Could not run missing-tool');
      assert.strictEqual(failure.output, '');
    });
  });

  it.effect('fails naming the tool and its deadline when the tool has not ended by then', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool(
          'node',
          ChildProcess.make('node', ['-e', "process.stdout.write('started'); setInterval(() => {}, 1000);"], {
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
          Duration.millis(300),
        ),
      );

      assert.strictEqual(failure.message, 'node had not finished after 300ms and was stopped');
      assert.strictEqual(failure.output, '');
    });
  });

  it.effect('gives a non-zero exit code to the caller, with everything the tool printed', () => {
    return Effect.gen(function* () {
      const failing = ChildProcess.make('node', ['-e', "process.stdout.write('out '); process.stderr.write('err'); process.exit(3);"], {
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      });

      const run = yield* runTool('node script', failing, LONG_ENOUGH);

      assert.deepStrictEqual([run.exitCode, run.stdout, run.output, run.tool], [3, 'out ', 'out err', 'node script']);
    });
  });

  it('a failure with output reads as its message, then what the tool printed', () => {
    const failure = ToolFailed.make({
      message: 'node script failed with exit code 3.',
      output: 'out err',
    });

    assert.strictEqual(failure[CliError.userMessage], 'node script failed with exit code 3.\n\nout err');
  });

  it('a failure without output reads as its message alone', () => {
    const failure = ToolFailed.make({
      message: 'The tool is missing.',
      output: ' \n',
    });

    assert.strictEqual(failure[CliError.userMessage], 'The tool is missing.');
  });
});
