import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { runTool } from '#src/shared/api/tool-run.ts';

/**
 * A deadline no case reaches, for a tool that ends by itself.
 */
const LONG_ENOUGH = Duration.seconds(30);

// A live clock, since a timeout never fires on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Tool run', (it) => {
  it.effect('returns what a tool printed to its standard output', () => {
    return Effect.gen(function* () {
      const stdout = yield* runTool({
        args: ['-e', 'process.stdout.write("ready")'],
        cwd: '.',
        deadline: LONG_ENOUGH,
        tool: 'node',
      });

      assert.strictEqual(stdout, 'ready');
    });
  });

  it.effect('fails with everything a tool printed when it exits with an error', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool({
          args: ['-e', 'process.stdout.write("out "); process.stderr.write("err"); process.exit(3)'],
          cwd: '.',
          deadline: LONG_ENOUGH,
          tool: 'node',
        }),
      );

      assert.deepStrictEqual([failure.message, failure.output], ['node -e failed with exit code 3 in ..', 'out err']);
    });
  });

  it.effect('fails with the reason when the tool cannot be run at all', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool({
          args: [],
          cwd: '.',
          deadline: LONG_ENOUGH,
          tool: 'studio-missing-tool',
        }),
      );

      assert.include(failure.message, 'Could not run studio-missing-tool: ');
      assert.strictEqual(failure.output, '');
    });
  });

  it.effect('fails with the signal and everything a tool printed when a signal stopped it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool({
          args: ['-e', "process.stdout.write('out ', () => process.stderr.write('err', () => process.kill(process.pid, 'SIGKILL')));"],
          cwd: '.',
          deadline: LONG_ENOUGH,
          tool: 'node',
        }),
      );

      assert.deepStrictEqual([failure.message, failure.output], ['node was stopped by SIGKILL before it finished', 'out err']);
    });
  });

  it.effect('fails naming the tool and its deadline when the tool has not ended by then', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runTool({
          args: ['-e', 'setInterval(() => {}, 1000);'],
          cwd: '.',
          deadline: Duration.millis(300),
          tool: 'node',
        }),
      );

      assert.deepStrictEqual([failure.message, failure.output], ['node had not finished after 300ms and was stopped', '']);
    });
  });
});
