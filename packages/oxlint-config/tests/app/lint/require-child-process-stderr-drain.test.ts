import { requireChildProcessStderrDrain } from '#src/app/lint/require-child-process-stderr-drain.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'undrainedStderr',
};

ruleTester.run('studio/require-child-process-stderr-drain', requireChildProcessStderrDrain, {
  invalid: [
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(command); return yield* collect(handle.stdout); };',
      errors: [ERROR],
      name: 'stdout read, stderr never',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(command); const text = yield* collect(handle.stdout); const code = yield* handle.exitCode; return [text, code]; };',
      errors: [ERROR],
      name: 'stdout and the exit code, not stderr',
    },
    {
      code: 'const run = function* () { const handle = yield* Effect.catch(spawner.spawn(command), recover); return yield* collect(handle.stdout); };',
      errors: [ERROR],
      name: 'a spawn inside a wrapper',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', ['dev'], { stderr: 'pipe' })); return yield* collect(handle.stdout); };",
      errors: [ERROR],
      name: 'a command that pipes stderr',
    },
  ],
  valid: [
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(command); return yield* Effect.all([collect(handle.stdout), collect(handle.stderr)]); };',
      name: 'stdout and stderr',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(command); return yield* collect(handle.all); };',
      name: 'both interleaved',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', ['dev'], { stderr: 'ignore' })); return yield* collect(handle.stdout); };",
      name: 'stderr ignored',
    },
    {
      code: "const run = function* () { const handle = yield* spawner.spawn(ChildProcess.make('vp', ['dev'], { stderr: 'inherit' })); return yield* collect(handle.stdout); };",
      name: 'stderr inherited',
    },
    {
      code: 'const run = function* () { const handle = yield* spawner.spawn(command); return yield* handle.exitCode; };',
      name: 'no output read',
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
