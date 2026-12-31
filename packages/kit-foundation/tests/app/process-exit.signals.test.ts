import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { runModule } from '#tests/helpers/ending-module.ts';

layer(NodeServices.layer)('Process exit on a signal', (it) => {
  it.effect.each([
    {
      signal: 'SIGHUP',
    },
    {
      signal: 'SIGINT',
    },
    {
      signal: 'SIGTERM',
    },
  ])('ends with its code on $signal while it waits for an output that never flushes', ({ signal }) => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        process.stdout.write = () => true;

        setTimeout(() => {
          process.stderr.write('still running');
        }, 1000);

        exitProcess(2);
        process.kill(process.pid, '${signal}');
      `);

      assert.deepStrictEqual([run.exitCode, run.stderr], [2, '']);
    });
  });

  it.effect.each([
    {
      signal: 'SIGHUP',
    },
    {
      signal: 'SIGINT',
    },
    {
      signal: 'SIGTERM',
    },
  ])('ends with its code on a second $signal that comes while a listener to the exit is busy', ({ signal }) => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        process.stdout.write = () => true;

        process.on('exit', () => {
          process.kill(process.pid, '${signal}');
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
        });

        exitProcess(2);
        process.kill(process.pid, '${signal}');
        setTimeout(() => {}, 1000);
      `);

      assert.strictEqual(run.exitCode, 2);
    });
  });
});
