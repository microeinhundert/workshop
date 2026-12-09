import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How much a stand-in bin writes before it ends: more than a pipe holds, so a write that has not flushed when the
 * process exits would be cut off.
 */
const OUTPUT_LENGTH = 1_000_000;

/**
 * A module that stands in for a tool's bin: it keeps a timer running, as a configuration module might, writes more than
 * a pipe holds and ends with code 3.
 */
const binModule = (processExit: string) => {
  return unindent`
    import { exitProcess } from '${processExit}';

    setInterval(() => {}, 1000);
    globalThis.process.stdout.write('x'.repeat(${OUTPUT_LENGTH}));
    exitProcess(3);
  `;
};

layer(NodeServices.layer)('Process exit', (it) => {
  it.effect('ends the process with its code once standard output has flushed, though a timer still runs', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const processExit = path.resolve(import.meta.dirname, '../../src/app/process-exit.ts');

      const folder = yield* temporaryDirectory({
        'bin.mjs': binModule(processExit),
      });

      const run = yield* runProcess(
        ChildProcess.make('node', [path.join(folder, 'bin.mjs')], {
          forceKillAfter: Duration.seconds(5),
          stdin: 'ignore',
        }),
      );

      assert.deepStrictEqual([run.exitCode, run.stdout.length], [3, OUTPUT_LENGTH]);
    });
  });
});
