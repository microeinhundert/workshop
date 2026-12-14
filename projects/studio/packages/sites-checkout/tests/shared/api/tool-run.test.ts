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

      assert.deepStrictEqual([failure.message, failure.output], ['node -e in . failed with exit code 3.', 'out err']);
    });
  });
});
