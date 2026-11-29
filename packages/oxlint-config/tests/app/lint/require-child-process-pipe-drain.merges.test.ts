import { requireChildProcessPipeDrain } from '#src/app/lint/require-child-process-pipe-drain.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'undrainedPipe',
};

/**
 * A spawn of a command written in place, with its options.
 */
const spawnWith = (options: string, body: string): string => {
  return `const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', ['dev'], ${options})); ${body} };`;
};

/**
 * A spawn of a command written in place, bound by a destructuring.
 */
const destructure = (pattern: string, body: string): string => {
  return `const run = function* () { const ${pattern} = yield* spawner.spawn(ChildProcess.make('vp', {})); ${body} };`;
};

ruleTester.run('studio/require-child-process-pipe-drain (merges and cut-short reads)', requireChildProcessPipeDrain, {
  invalid: [
    {
      code: spawnWith('{}', "return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr, { haltStrategy: 'either' })));"),
      errors: [ERROR],
      name: 'a merge step that halts when either ends',
    },
    {
      code: spawnWith('{}', 'return yield* Stream.runHead(handle.stdout);'),
      errors: [ERROR],
      name: 'a runHead of stdout, which stops reading after one chunk',
    },
    {
      code: spawnWith('{}', 'return yield* Stream.runHead(handle.stdout) && collect(handle.stderr);'),
      errors: [ERROR],
      name: 'a runHead of stdout beside a separate stderr read',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.take(5), Stream.merge(handle.stderr)));'),
      errors: [ERROR],
      name: 'stdout cut short by take before a merge',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr), Stream.takeWhile(keep)));'),
      errors: [ERROR],
      name: 'a merge cut short by takeWhile',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(Stream.take(handle.stdout, 5), handle.stderr));'),
      errors: [ERROR],
      name: 'a data-first take of stdout inside a merge',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(Stream.takeUntil(keep)(handle.stdout), handle.stderr));'),
      errors: [ERROR],
      name: 'an applied takeUntil of stdout inside a merge',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stdout, handle.stderr, { haltStrategy: strategy }));'),
      errors: [ERROR],
      name: 'a merge with a haltStrategy that is no literal',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeResult(handle.stdout, other)) && collect(handle.stderr);'),
      errors: [ERROR],
      name: 'a mergeResult of stdout only, with stderr read on its own',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeLeft(handle.stdout, other)) && collect(handle.stderr);'),
      errors: [ERROR],
      name: 'a mergeLeft of stdout only, with stderr read on its own',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stderr, handle.stdout, { haltStrategy: 'left' }));"),
      errors: [ERROR],
      name: 'a merge that halts when stderr ends',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stdout, handle.stderr, { haltStrategy: 'right' }));"),
      errors: [ERROR],
      name: 'a merge that halts when the right operand, stderr, ends',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stdout, handle.stderr, { haltStrategy: 'either' }));"),
      errors: [ERROR],
      name: 'a merge that halts when either ends',
    },
    {
      code: spawnWith('{}', 'return yield* Stream.runDrain(Stream.drainFork(handle.stderr, handle.stdout));'),
      errors: [ERROR],
      name: 'a drainFork that governs by stderr',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stderr.pipe(Stream.drainFork(handle.stdout)));'),
      errors: [ERROR],
      name: 'a drainFork step that governs by stderr',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeLeft(handle.stderr, handle.stdout));'),
      errors: [ERROR],
      name: 'a mergeLeft that governs by stderr',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stderr.pipe(Stream.mergeLeft(handle.stdout)));'),
      errors: [ERROR],
      name: 'a mergeLeft step that governs by stderr',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeRight(handle.stdout, handle.stderr));'),
      errors: [ERROR],
      name: 'a mergeRight that governs by stderr',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.mergeRight(handle.stderr)));'),
      errors: [ERROR],
      name: 'a mergeRight step that governs by stderr',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stdout, handle.stderr).pipe(Stream.take(5)));'),
      errors: [ERROR],
      name: 'a merge of both cut short by take above it',
    },
    {
      code: spawnWith('{}', 'return yield* Stream.runHead(Stream.merge(handle.stdout, handle.stderr));'),
      errors: [ERROR],
      name: 'a merge of both cut short by runHead above it',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeAll([handle.stdout, handle.stderr], { concurrency: 2 }).pipe(Stream.take(1)));'),
      errors: [ERROR],
      name: 'a mergeAll of both cut short by take above it',
    },
    {
      code: spawnWith('{}', 'return yield* collect(other.pipe(Stream.merge(handle.stdout), Stream.take(5))) && collect(handle.stderr);'),
      errors: [ERROR],
      name: 'a read in a merge step cut short by a later take',
    },
  ],
  valid: [
    {
      code: destructure('{ stdout, stderr }', 'return yield* stdout.pipe(Stream.drainFork(stderr), Stream.runDrain);'),
      name: 'destructured streams drained beside each other in a pipeline',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr, { haltStrategy: "both" })));'),
      name: 'a merge step that halts on both ends',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeLeft(handle.stdout, handle.stderr));'),
      name: 'both read by a mergeLeft',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.mergeLeft(handle.stderr)));'),
      name: 'both read by a mergeLeft step',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeResult(handle.stdout, handle.stderr));'),
      name: 'both read by a mergeResult',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.mergeResult(handle.stderr)));'),
      name: 'both read by a mergeResult step',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stdout, handle.stderr, { haltStrategy: 'left' }));"),
      name: 'a merge that halts when stdout ends',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stderr, handle.stdout, { haltStrategy: 'right' }));"),
      name: 'a merge that halts when the right operand, stdout, ends',
    },
    {
      code: spawnWith('{}', "return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr, { haltStrategy: 'left' })));"),
      name: 'a merge step that halts when the stream it starts from, stdout, ends',
    },
    {
      code: spawnWith('{}', "return yield* collect(handle.stderr.pipe(Stream.merge(handle.stdout, { haltStrategy: 'right' })));"),
      name: 'a merge step that halts when its own stream, stdout, ends',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeRight(handle.stderr, handle.stdout));'),
      name: 'a mergeRight that governs by stdout',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stderr.pipe(Stream.mergeRight(handle.stdout)));'),
      name: 'a mergeRight step that governs by stdout',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeRight(handle.stdout)(handle.stderr));'),
      name: 'an applied mergeRight that governs by stdout',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeLeft(handle.stderr)(handle.stdout));'),
      name: 'an applied mergeLeft that governs by stdout',
    },
  ],
});
