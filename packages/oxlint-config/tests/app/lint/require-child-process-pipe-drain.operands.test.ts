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
  ],
});
