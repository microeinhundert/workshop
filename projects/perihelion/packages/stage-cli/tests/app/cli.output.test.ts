import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long the case may take, whose command line starts a process of its own and whose reader waits a second.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * How much the command line has to print, far more than a pipe holds.
 */
const PRINTED = 1_000_000;

/**
 * A module Node loads first that prints a long answer, as a check that lists a problem on every line does.
 */
const LONG_ANSWER = `process.stdout.write('x'.repeat(${PRINTED}));\n`;

layer(NodeServices.layer)('The command line whose answer is read slowly', (it) => {
  it.effect(
    'prints all of it before a failure ends the process',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const folder = yield* temporaryDirectory({
          'long-answer.mjs': LONG_ANSWER,
          'Perihelion.uproject': '{}',
        });

        const commandLine = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts');

        const { stdout } = yield* runProcess(
          ChildProcess.make('sh', ['-c', 'node --import "$0" "$1" comments Gone.h 2>/dev/null | (sleep 1; wc -c)', path.join(folder, 'long-answer.mjs'), commandLine], {
            cwd: folder,
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
        );

        assert.strictEqual(String.trim(stdout), `${PRINTED}`);
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
