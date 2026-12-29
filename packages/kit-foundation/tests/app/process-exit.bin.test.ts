import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, unindent, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { runModule } from '#tests/helpers/ending-module.ts';

/**
 * How much a stand-in bin writes before it ends: more than a pipe holds,
 * so a write that has not flushed when the process exits would be cut off.
 */
const OUTPUT_LENGTH = 1_000_000;

/**
 * A module that stands in for a tool's bin: it keeps a timer running, as a
 * configuration module might, writes more than a pipe holds and ends with code 3.
 */
const binModule = (processExit: string) => {
  return unindent`
    import { exitProcess } from '${processExit}';

    setInterval(() => {}, 1000);
    globalThis.process.stdout.write('x'.repeat(${OUTPUT_LENGTH}));
    exitProcess(3);
  `;
};

/**
 * Runs a shell script in a folder of its own, with the path of a failing
 * program that writes much to each stream in `PROGRAM`: what it printed.
 */
const runScript = Effect.fnUntraced(function* (script: string) {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();

  return yield* runProcess(
    ChildProcess.make('sh', ['-c', script], {
      cwd: folder,
      env: {
        PROGRAM: path.resolve(import.meta.dirname, '../helpers/long-failing-program.ts'),
      },
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
  );
});

/**
 * The words of a text.
 */
const words = (text: string) => {
  return pipe(text, String.trim, String.split(/\s+/u));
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
          forceKillAfter: WRITE_GRACE,
          stdin: 'ignore',
        }),
      );

      assert.deepStrictEqual([run.exitCode, run.stdout.length], [3, OUTPUT_LENGTH]);
    });
  });

  it.effect('gives a slow reader of each stream all of what a failing program wrote, then ends with its code', () => {
    return Effect.gen(function* () {
      // Each reader takes one byte before it pauses, so its pause starts with the
      // program's writing and not with the program's start, which a busy machine delays.
      const run = yield* runScript(unindent`
        slowly() { { dd bs=1 count=1 2> /dev/null; sleep 0.1; cat; } | wc -c; }
        {
          { node "$PROGRAM" 2>&3; echo $? > code; } | slowly > out
        } 3>&1 | slowly > err
        cat code out err
      `);

      assert.deepStrictEqual(words(run.stdout), ['1', `${OUTPUT_LENGTH}`, `${OUTPUT_LENGTH}`]);
    });
  });

  it.effect('ends a failing program with its code and no word of the pipe where the reader of standard output has gone', () => {
    return Effect.gen(function* () {
      const run = yield* runScript(unindent`
        { node "$PROGRAM" 2> err; echo $? > code; } | head -c 1 > /dev/null
        cat code
        tr -d 'x\\n' < err
        wc -c < err
      `);

      assert.deepStrictEqual(words(run.stdout), ['1', `${OUTPUT_LENGTH}`]);
    });
  });

  it.effect('ends a failing program with its code where the reader of standard error has gone, its answer whole', () => {
    return Effect.gen(function* () {
      const run = yield* runScript(unindent`
        { node "$PROGRAM" 2>&1 > out; echo $? > code; } | head -c 1 > /dev/null
        cat code
        wc -c < out
      `);

      assert.deepStrictEqual(words(run.stdout), ['1', `${OUTPUT_LENGTH}`]);
    });
  });

  it.effect.each([
    {
      code: 0,
      thrown: "new Error('too late')",
    },
    {
      code: 2,
      thrown: "'too late'",
    },
  ])('keeps the code $code where an exception nothing catches comes while the outputs flush: $thrown', ({ code, thrown }) => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        queueMicrotask(() => {
          throw ${thrown};
        });

        exitProcess(${code});
      `);

      assert.strictEqual(run.exitCode, code);
      assert.include(run.stderr, 'too late');
    });
  });

  it.effect.each([
    {
      code: 0,
    },
    {
      code: 2,
    },
  ])('ends with the code $code where its last step throws, and reports what it threw', ({ code }) => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        exitProcess(${code}, () => {
          throw new Error('no last step');
        });
      `);

      assert.strictEqual(run.exitCode, code);
      assert.include(run.stderr, 'no last step');
    });
  });

  it.effect('ends with its code where the process ends of itself, since an output never says it has flushed', () => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        globalThis.process.stdout.write = () => true;
        exitProcess(2);
      `);

      assert.strictEqual(run.exitCode, 2);
    });
  });

  it.effect('keeps its code where an exception comes that cannot be told, since reading it throws', () => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        queueMicrotask(() => {
          throw Object.defineProperty(new Error('untold'), 'stack', {
            get: () => {
              throw new Error('no stack');
            },
          });
        });

        exitProcess(2);
      `);

      assert.strictEqual(run.exitCode, 2);
      assert.include(run.stderr, 'An exception that cannot be read came while the process ended.');
    });
  });

  it.effect.each([
    {
      code: 0,
    },
    {
      code: 2,
    },
  ])('ends with the code $code, whatever still runs, where a listener to the exit throws', ({ code }) => {
    return Effect.gen(function* () {
      const run = yield* runModule(unindent`
        globalThis.process.on('exit', () => {
          throw new Error('no exit');
        });

        setTimeout(() => {
          globalThis.process.stdout.write('still running');
        }, 1000);

        exitProcess(${code});
      `);

      assert.deepStrictEqual([run.exitCode, run.stdout], [code, '']);
      assert.include(run.stderr, 'no exit');
    });
  });

  it.effect('reports a late exception once where the reader of standard error has gone, while standard output flushes', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'late.mjs': unindent`
          import { existsSync, writeFileSync } from 'node:fs';

          import { exitProcess } from '${path.resolve(import.meta.dirname, '../../src/app/process-exit.ts')}';

          const { stderr, stdout } = globalThis.process;
          const write = stderr.write.bind(stderr);
          let writes = 0;
          let countsLeft = 5;
          let ending = false;

          stderr.write = (...said) => {
            writes += 1;

            return write(...said);
          };

          setInterval(() => {
            if (ending) {
              stdout.write(String(writes) + ' ');
              countsLeft -= 1;

              if (countsLeft === 0) {
                writeFileSync('counted', '');
              }
            } else if (existsSync('gone')) {
              ending = true;
              exitProcess(2);
              throw new Error('too late');
            }
          }, 20);

          stdout.write('x'.repeat(${OUTPUT_LENGTH}));
        `,
      });

      // The exception waits until the reader of standard error has gone, and the reader of standard output until the
      // reports have been counted several times after the exception, or the program has ended without that.
      const script = unindent`
        {
          { node late.mjs 2>&3; echo $? > code; : > counted; } | { until [ -e counted ]; do sleep 0.05; done; tr -d x; } > writes
        } 3>&1 | { exec <&-; : > gone; }
        cat code writes
      `;

      const run = yield* runProcess(
        ChildProcess.make('sh', ['-c', script], {
          cwd: folder,
          forceKillAfter: WRITE_GRACE,
          stdin: 'ignore',
        }),
      );

      const [code, ...writes] = words(run.stdout);

      assert.deepStrictEqual([code, Array.last(writes)], ['2', Option.some('1')]);
    });
  });
});
