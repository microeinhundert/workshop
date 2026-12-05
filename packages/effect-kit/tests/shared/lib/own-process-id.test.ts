import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Number, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { ownProcessId } from '#src/shared/lib/own-process-id.ts';
import { runProcess } from '#src/shared/lib/run-process.ts';

/**
 * How long a child gets to stop when its run is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(2);

layer(NodeServices.layer, {
  excludeTestServices: true,
})('ownProcessId', (it) => {
  it.effect('is the id a child of this process reads as its parent', () => {
    return Effect.gen(function* () {
      const run = yield* runProcess(
        ChildProcess.make('node', ['-e', 'process.stdout.write(String(process.ppid))'], {
          forceKillAfter: SHUTDOWN_GRACE,
          stdin: 'ignore',
        }),
      );

      const id = yield* ownProcessId;

      assert.deepStrictEqual(Number.parse(String.trim(run.stdout)), Option.some(id));
    });
  });
});
