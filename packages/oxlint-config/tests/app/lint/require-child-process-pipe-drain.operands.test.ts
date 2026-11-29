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

ruleTester.run('studio/require-child-process-pipe-drain (operands)', requireChildProcessPipeDrain, {
  invalid: [
    {
      code: spawnWith('{}', 'return yield* collect(Stream.concat(handle.stdout, handle.stderr).pipe(Stream.merge(other)));'),
      errors: [ERROR],
      name: 'a concatenation of both, merged with another stream',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(Stream.concat(handle.stdout, handle.stderr), other));'),
      errors: [ERROR],
      name: 'a concatenation of both, inside a merge of another stream',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([Effect.andThen(collect(handle.stdout), collect(handle.stderr))], { concurrency: 2 });'),
      errors: [ERROR],
      name: 'both read one after the other inside one element of a concurrent Effect.all',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([Effect.all([collect(handle.stdout), collect(handle.stderr)])], { concurrency: 2 });'),
      errors: [ERROR],
      name: 'both read by a sequential Effect.all inside a concurrent one',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stdout, handle.stderr, { haltStrategy: 'left' }));"),
      errors: [ERROR],
      name: 'a merge that halts when stdout ends',
    },
    {
      code: spawnWith('{}', "return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr, { haltStrategy: 'either' })));"),
      errors: [ERROR],
      name: 'a merge step that halts when either ends',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeAll([handle.stdout, handle.stderr], { concurrency: 1 }));'),
      errors: [ERROR],
      name: 'both merged by a mergeAll with a concurrency of one',
    },
    {
      code: spawnWith('{}', 'return yield* collect(other.pipe(Stream.merge(handle.stderr))) && collect(handle.stdout);'),
      errors: [ERROR],
      name: 'a merge in the pipeline of another stream, beside a separate stdout read',
    },
    {
      code: destructure('{ stdout, stderr }', 'return yield* stdout.pipe(Stream.concat(stderr), Stream.merge(other), Stream.runDrain);'),
      errors: [ERROR],
      name: 'destructured streams concatenated in a pipeline that is merged with another',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout.pipe(Stream.merge(other))), collect(handle.stderr)]);'),
      errors: [ERROR],
      name: 'a merge of another stream inside a sequential Effect.all',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([Effect.gen(function* () { yield* collect(handle.stdout); yield* collect(handle.stderr); }), other], { concurrency: 2 });'),
      errors: [ERROR],
      name: 'both read one after the other inside a callback of a concurrent Effect.all',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), handle.exitCode, collect(handle.stderr)], { concurrency: 2 });'),
      errors: [ERROR],
      name: 'three reads in an Effect.all with a concurrency of two, so stderr starts after another read ends',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.forEach([handle.stdout, handle.exitCode, handle.stderr], collect, { concurrency: 2 });'),
      errors: [ERROR],
      name: 'three elements in an Effect.forEach with a concurrency of two',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeAll([handle.stdout, other, handle.stderr], { concurrency: 2 }));'),
      errors: [ERROR],
      name: 'three streams in a mergeAll with a concurrency of two',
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
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)], { concurrency: someCount });'),
      errors: [ERROR],
      name: 'both read with a concurrency the tree does not show',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stdout, handle.stderr, options));'),
      errors: [ERROR],
      name: 'a merge with options held in a variable',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stdout, handle.stderr, { ...options }));'),
      errors: [ERROR],
      name: 'a merge with options spread in',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stdout, handle.stderr, { haltStrategy: strategy }));'),
      errors: [ERROR],
      name: 'a merge with a haltStrategy that is no literal',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.merge(handle.stdout, handle.stderr, { [key]: 'both' }));"),
      errors: [ERROR],
      name: 'a merge with a computed option key',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr, options)));'),
      errors: [ERROR],
      name: 'a merge step with options held in a variable',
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
  ],
  valid: [
    {
      code: destructure('{ stdout, stderr }', 'return yield* stdout.pipe(Stream.drainFork(stderr), Stream.runDrain);'),
      name: 'destructured streams drained beside each other in a pipeline',
    },
    {
      code: spawnWith('{}', 'return yield* pipe([handle.stdout, handle.stderr], Effect.forEach(collect, { concurrency: 2 }));'),
      name: 'both read by a data-last Effect.forEach with a concurrency of two',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stderr)(handle.stdout));'),
      name: 'both merged by the applied curried form',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeAll([handle.stdout, handle.stderr], { concurrency: 2 }));'),
      name: 'both merged by a mergeAll with a concurrency of two',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr, { haltStrategy: "both" })));'),
      name: 'a merge step that halts on both ends',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout.pipe(Stream.merge(other))), collect(handle.stderr)], { concurrency: 2 });'),
      name: 'a merge of another stream inside a concurrent Effect.all',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all({ out: collect(handle.stdout), err: collect(handle.stderr) }, { concurrency: 2 });'),
      name: 'both read as members of an object given to a concurrent Effect.all',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([Effect.andThen(other, collect(handle.stderr)), collect(handle.stdout)], { concurrency: 2 });'),
      name: 'one read after another effect, beside the other read',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), handle.exitCode, collect(handle.stderr)], { concurrency: 3 });'),
      name: 'three reads in an Effect.all with a concurrency of three',
    },
    {
      code: spawnWith('{}', "return yield* Effect.all([collect(handle.stdout), handle.exitCode, collect(handle.stderr)], { concurrency: 'unbounded' });"),
      name: 'three reads in an Effect.all with an unbounded concurrency',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.forEach([handle.stdout, handle.exitCode, handle.stderr], collect, { concurrency: 3 });'),
      name: 'three elements in an Effect.forEach with a concurrency of three',
    },
    {
      code: spawnWith('{}', "return yield* Effect.forEach([handle.stdout, handle.exitCode, handle.stderr], collect, { concurrency: 'unbounded' });"),
      name: 'three elements in an Effect.forEach with an unbounded concurrency',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeAll([handle.stdout, other, handle.stderr], { concurrency: 3 }));'),
      name: 'three streams in a mergeAll with a concurrency of three',
    },
    {
      code: spawnWith('{}', "return yield* collect(Stream.mergeAll([handle.stdout, other, handle.stderr], { concurrency: 'unbounded' }));"),
      name: 'three streams in a mergeAll with an unbounded concurrency',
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
      code: spawnWith('{}', 'return yield* collect(Stream.mergeRight(handle.stdout, handle.stderr));'),
      name: 'both read by a mergeRight',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.mergeRight(handle.stderr)));'),
      name: 'both read by a mergeRight step',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.mergeResult(handle.stdout, handle.stderr));'),
      name: 'both read by a mergeResult',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.mergeResult(handle.stderr)));'),
      name: 'both read by a mergeResult step',
    },
  ],
});
