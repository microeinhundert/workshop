import { requireChildProcessStderrDrain } from '#src/app/lint/require-child-process-stderr-drain.ts';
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

ruleTester.run('studio/require-child-process-stderr-drain', requireChildProcessStderrDrain, {
  invalid: [
    {
      code: spawnWith('{}', 'return handle.pid;'),
      errors: [ERROR],
      name: 'a handle member that holds no output, which leaves both pipes full',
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
      code: spawnWith('{}', 'const text = yield* collect(handle.stdout); const code = yield* handle.exitCode; return [text, code];'),
      errors: [ERROR],
      name: 'stdout and the exit code, not stderr',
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
      name: 'a spawn inside a wrapper',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', {})).pipe(Effect.mapError(failed)); return yield* collect(handle.stdout); };",
      errors: [ERROR],
      name: 'a spawn at the start of a pipeline',
    },
    {
      code: "const run = function* () { const { stdout } = yield* spawner.spawn(ChildProcess.make('vp', {})); return yield* collect(stdout); };",
      errors: [ERROR],
      name: 'a destructured handle that takes stdout only',
    },
    {
      code: "const command = ChildProcess.make('vp', {});\nconst run = function* () { const handle = yield* spawner.spawn(command); return yield* collect(handle.stdout); };",
      errors: [ERROR],
      name: 'a command bound to a const',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make({ cwd })`vp dev`); return yield* collect(handle.stdout); };',
      errors: [ERROR],
      name: 'a command that tags a template',
    },
  ],
  valid: [
    {
      code: spawnWith('{}', 'return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)]);'),
      name: 'stdout and stderr',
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
      code: "const run = function* () { const { stdout, stderr } = yield* spawner.spawn(ChildProcess.make('vp', {})); return yield* Effect.all([collect(stdout), collect(stderr)]); };",
      name: 'a destructured handle that takes both',
    },
    {
      code: "const run = function* () { const { stdout, ...rest } = yield* spawner.spawn(ChildProcess.make('vp', {})); return yield* collect(stdout); };",
      name: 'a destructured handle with a rest element',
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
  ],
});
