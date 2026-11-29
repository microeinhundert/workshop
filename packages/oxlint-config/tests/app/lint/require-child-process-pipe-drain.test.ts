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

ruleTester.run('studio/require-child-process-pipe-drain', requireChildProcessPipeDrain, {
  invalid: [
    {
      code: spawnWith('{}', 'yield* handle.stdout.pipe(Stream.map(decode), Stream.runDrain); return yield* Stream.runDrain(handle.stderr);'),
      errors: [ERROR],
      name: 'a pipeline step that is no merge, with stderr read afterwards',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.merge(other), Stream.map(decode))) && collect(handle.stderr);'),
      errors: [ERROR],
      name: 'a merge of another stream, with stderr read on its own',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout);'),
      errors: [ERROR],
      name: 'stdout read, stderr never',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stderr);'),
      errors: [ERROR],
      name: 'stderr read, stdout never',
    },
    {
      code: spawnWith('{}', 'return yield* handle.exitCode;'),
      errors: [ERROR],
      name: 'only the exit code of a handle, which leaves both pipes full',
    },
    {
      code: spawnWith('{}', 'return handle.pid;'),
      errors: [ERROR],
      name: 'a handle member that holds no output, which leaves both pipes full',
    },
    {
      code: spawnWith('{}', 'const text = yield* collect(handle.stdout); const code = yield* handle.exitCode; return [text, code];'),
      errors: [ERROR],
      name: 'stdout and the exit code, not stderr',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)]);'),
      errors: [ERROR],
      name: 'both read by an Effect.all that runs them one after the other',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)], { concurrency: 1 });'),
      errors: [ERROR],
      name: 'both read with a concurrency of one',
    },
    {
      code: spawnWith('{}', 'const out = yield* collect(handle.stdout); const err = yield* collect(handle.stderr); return [out, err];'),
      errors: [ERROR],
      name: 'both read one after the other',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.forEach([handle.stdout, handle.stderr], collect);'),
      errors: [ERROR],
      name: 'both read by an Effect.forEach that is sequential by default',
    },
    {
      code: spawnWith("{ stderr: 'pipe' }", 'return yield* collect(handle.stdout);'),
      errors: [ERROR],
      name: 'a command that pipes stderr',
    },
    {
      code: spawnWith("{ stderr: 'ignore' }", 'return yield* collect(handle.stderr);'),
      errors: [ERROR],
      name: 'stderr ignored but stdout unread',
    },
    {
      code: "const run = function* () { const handle = yield* Effect.catch(spawner.spawn(ChildProcess.make('vp', {})), recover); return yield* collect(handle.stdout); };",
      errors: [ERROR],
      name: 'a spawn inside a wrapper that returns the handle',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', {})).pipe(Effect.mapError(failed)); return yield* collect(handle.stdout); };",
      errors: [ERROR],
      name: 'a spawn at the start of a pipeline that returns the handle',
    },
    {
      code: destructure('{ stdout }', 'return yield* collect(stdout);'),
      errors: [ERROR],
      name: 'a destructured handle that takes stdout only',
    },
    {
      code: destructure('{ stdout, stderr }', 'return yield* collect(stdout);'),
      errors: [ERROR],
      name: 'a destructured stderr that is never used',
    },
    {
      code: destructure('{ stdout, stderr }', 'return yield* Effect.all([collect(stdout), collect(stderr)]);'),
      errors: [ERROR],
      name: 'destructured streams read one after the other',
    },
    {
      code: "const command = ChildProcess.make('vp', {});\nconst run = function* () { const handle = yield* spawner.spawn(command); return yield* collect(handle.stdout); };",
      errors: [ERROR],
      name: 'a command bound to a const',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make({ cwd })`vp dev`); return yield* collect(handle.stdout); };',
      errors: [ERROR],
      name: 'a command that tags a template with options',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make`vp dev`); return yield* collect(handle.stdout); };',
      errors: [ERROR],
      name: 'a command that is a bare template tag',
    },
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
      code: spawnWith('{}', 'return yield* handle.stdout.pipe(Stream.drainFork(handle.stderr), Stream.runDrain);'),
      name: 'one drained beside the other in a pipeline of the stream',
    },
    {
      code: spawnWith('{}', 'return yield* collect(pipe(handle.stdout, Stream.merge(handle.stderr)));'),
      name: 'both merged by a step of a pipe call',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.stdout.pipe(Stream.merge(handle.stderr), Stream.map(decode)));'),
      name: 'both merged by a step before another step',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)], { concurrency: 2 });'),
      name: 'both read by an Effect.all with a concurrency of two',
    },
    {
      code: spawnWith('{}', "return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)], { concurrency: 'unbounded' });"),
      name: 'both read by an Effect.all that is unbounded',
    },
    {
      code: spawnWith('{}', 'return yield* Effect.forEach([handle.stdout, handle.stderr], collect, { concurrency: 2 });'),
      name: 'both read by an Effect.forEach with a concurrency of two',
    },
    {
      code: spawnWith('{}', 'return yield* collect(Stream.merge(handle.stdout, handle.stderr));'),
      name: 'both merged into one stream',
    },
    {
      code: spawnWith('{}', 'return yield* Stream.runDrain(Stream.drainFork(handle.stdout, handle.stderr));'),
      name: 'one drained beside the other',
    },
    {
      code: spawnWith('{}', 'return yield* collect(handle.all);'),
      name: 'both interleaved',
    },
    {
      code: spawnWith("{ stderr: 'ignore' }", 'return yield* collect(handle.stdout);'),
      name: 'stderr ignored',
    },
    {
      code: spawnWith("{ stderr: 'inherit' }", 'return yield* collect(handle.stdout);'),
      name: 'stderr inherited',
    },
    {
      code: spawnWith("{ stderr: { stream: 'ignore' } }", 'return yield* collect(handle.stdout);'),
      name: 'stderr ignored in the object form',
    },
    {
      code: spawnWith("{ stdout: 'inherit' }", 'return yield* collect(handle.stderr);'),
      name: 'stdout inherited and stderr read',
    },
    {
      code: spawnWith("{ stdout: 'ignore', stderr: 'ignore' }", 'return yield* handle.exitCode;'),
      name: 'both streams ignored',
    },
    {
      code: destructure('{ stdout, stderr }', 'return yield* Effect.all([collect(stdout), collect(stderr)], { concurrency: 2 });'),
      name: 'destructured streams read concurrently',
    },
    {
      code: "const run = function* () { const { stdout, ...rest } = yield* spawner.spawn(ChildProcess.make('vp', {})); return yield* collect(stdout); };",
      name: 'a destructured handle with a rest element',
    },
    {
      code: spawnWith('{}', 'return yield* recordOutput(handle, onLine);'),
      name: 'a handle passed to a call, which may read it',
    },
    {
      code: spawnWith('{}', 'return handle;'),
      name: 'a handle that is returned',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', {})).pipe(Effect.map(wrap)); return yield* collect(handle.stdout); };",
      name: 'a pipeline step that maps the handle to something else',
    },
    {
      code: "const run = function* () { const handle = yield* Effect.map(spawner.spawn(ChildProcess.make('vp', {})), wrap); return yield* collect(handle.stdout); };",
      name: 'a wrapper that maps the handle to something else',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', ['dev'], options)); return yield* collect(handle.stdout); };",
      name: 'options held in a variable',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', ['dev'], { ...defaults, cwd })); return yield* collect(handle.stdout); };",
      name: 'options that spread another object',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(command); return yield* collect(handle.stdout); };',
      name: 'a command the tree does not show',
    },
    {
      code: 'const run = function* () { return yield* spawner.string(command); };',
      name: 'the draining helper',
    },
    {
      code: 'const run = function* () { const handle = yield* other.open(command); return yield* collect(handle.stdout); };',
      name: 'a handle that is not a spawn',
    },
    {
      code: 'const run = (spawner, command) => { return spawner.spawn(command); };',
      name: 'a spawn returned without a handle binding',
    },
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
