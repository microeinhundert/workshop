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
});
