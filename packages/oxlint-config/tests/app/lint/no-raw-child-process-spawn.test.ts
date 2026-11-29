import { noRawChildProcessSpawn } from '#src/app/lint/no-raw-child-process-spawn.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'rawSpawn',
};

/**
 * Source that imports the service the way the code base does, then runs the body in a generator.
 */
const withService = (body: string): string => {
  return `import { ChildProcessSpawner } from 'effect/process';\nconst run = function* () { ${body} };`;
};

/**
 * Source that imports the process modules and `Effect`, then holds the body.
 */
const withProcess = (body: string): string => {
  return `import { Effect, pipe } from 'effect';\nimport { ChildProcess, ChildProcessSpawner } from 'effect/process';\n${body}`;
};

ruleTester.run('studio/no-raw-child-process-spawn', noRawChildProcessSpawn, {
  invalid: [
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const handle = yield* spawner.spawn(command);'),
      errors: [ERROR],
      name: 'the method of the yielded service',
    },
    {
      code: withService('const handle = yield* (yield* ChildProcessSpawner.ChildProcessSpawner).spawn(command);'),
      errors: [ERROR],
      name: 'the method of the service yielded in place',
    },
    {
      code: withService('const { spawn } = yield* ChildProcessSpawner.ChildProcessSpawner;'),
      errors: [ERROR],
      name: 'a destructured spawn',
    },
    {
      code: withService('const { exitCode, spawn: start } = yield* ChildProcessSpawner.ChildProcessSpawner;'),
      errors: [ERROR],
      name: 'a renamed destructured spawn',
    },
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const again = spawner; yield* again.spawn(command);'),
      errors: [ERROR],
      name: 'a const bound to the spawner',
    },
    {
      code: withService('const start = (yield* ChildProcessSpawner.ChildProcessSpawner).spawn;'),
      errors: [ERROR],
      name: 'spawn taken as a value',
    },
    {
      code: "import { ChildProcessSpawner } from 'effect/process';\nconst run = (spawner: (typeof ChildProcessSpawner.ChildProcessSpawner)['Service']) => spawner.spawn(command);",
      errors: [ERROR],
      name: 'a parameter typed as the service',
    },
    {
      code: "import { ChildProcessSpawner } from 'effect/process';\nconst run = ChildProcessSpawner.ChildProcessSpawner.use((spawner) => spawner.spawn(command));",
      errors: [ERROR],
      name: 'the parameter of use',
    },
    {
      code: "import { ChildProcessSpawner } from 'effect/process';\nconst run = ChildProcessSpawner.ChildProcessSpawner.spawn(command);",
      errors: [ERROR],
      name: 'an accessor on the service key',
    },
    {
      code: "import { ChildProcessSpawner as Spawner } from 'effect/process';\nconst run = function* () { const spawner = yield* Spawner.ChildProcessSpawner; yield* spawner.spawn(command); };",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: withProcess("const run = function* () { const handle = yield* ChildProcess.make('x', { stdin: 'ignore' }); };"),
      errors: [ERROR],
      name: 'a command yielded, which spawns it',
    },
    {
      code: withProcess("const command = ChildProcess.make('x', { stdin: 'ignore' }); const run = function* () { yield* command; };"),
      errors: [ERROR],
      name: 'a command bound to a const, yielded',
    },
    {
      code: withProcess("const run = Effect.flatMap(ChildProcess.make('x', { stdin: 'ignore' }), (handle) => handle.exitCode);"),
      errors: [ERROR],
      name: 'a command given to Effect.flatMap',
    },
    {
      code: withProcess("const run = ChildProcess.make('x', { stdin: 'ignore' }).pipe(Effect.tap(log), Effect.scoped);"),
      errors: [ERROR],
      name: 'a command piped into Effect.tap and Effect.scoped',
    },
    {
      code: withProcess("const run = pipe(ChildProcess.make('x', { stdin: 'ignore' }), Effect.scoped);"),
      errors: [ERROR],
      name: 'a command in a pipe call into Effect.scoped',
    },
    {
      code: withProcess('const run = Effect.scoped(ChildProcess.make`x`);'),
      errors: [ERROR],
      name: 'a template command given to Effect.scoped',
    },
  ],
  valid: [
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const code = yield* spawner.exitCode(command);'),
      name: 'the draining helper exitCode',
    },
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; const text = yield* spawner.string(command, { includeStderr: true });'),
      name: 'the draining helper string',
    },
    {
      code: withService('const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; return spawner.streamLines(command);'),
      name: 'the draining helper streamLines',
    },
    {
      code: withService('const { exitCode, string } = yield* ChildProcessSpawner.ChildProcessSpawner;'),
      name: 'destructured helpers',
    },
    {
      code: "import { ChildProcessSpawner } from 'effect/process';\nconst withFakeGh = (spawner: (typeof ChildProcessSpawner.ChildProcessSpawner)['Service']) => ChildProcessSpawner.make((command) => spawner.spawn(command));",
      name: 'a spawner implementation delegating to another spawner',
    },
    {
      code: 'const run = (child) => child.spawn(command);',
      name: 'a spawn that is no spawner of the service',
    },
    {
      code: 'const worker = new Worker(url); worker.spawn(command);',
      name: 'a method of another object',
    },
    {
      code: withProcess("const run = runProcess(ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command given to the primitive',
    },
    {
      code: withProcess("const run = function* () { const spawner = yield* ChildProcessSpawner.ChildProcessSpawner; return yield* spawner.exitCode(ChildProcess.make('x', { stdin: 'ignore' })); };"),
      name: 'a command given to a helper of the service',
    },
    {
      code: withProcess("const command = ChildProcess.make('x', { stdin: 'ignore' }); const run = Effect.map(runProcess(command), (done) => done.stdout);"),
      name: 'a command bound to a const, given to the primitive',
    },
    {
      code: withProcess('const run = Effect.flatMap(loadCommand, (command) => runProcess(command));'),
      name: 'Effect.flatMap of an effect that is no visible command',
    },
  ],
});
