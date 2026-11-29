import { noRawChildProcessSpawn } from '#src/app/lint/no-raw-child-process-spawn.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'rawSpawn',
};

/**
 * Source that imports the process modules and `Effect`, then holds the body.
 */
const withProcess = (body: string): string => {
  return `import { Effect, pipe } from 'effect';\nimport { ChildProcess, ChildProcessSpawner } from 'effect/process';\n${body}`;
};

ruleTester.run('studio/no-raw-child-process-spawn effect callbacks', noRawChildProcessSpawn, {
  invalid: [
    {
      code: withProcess("const run = Effect.catchEager(first, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the callback of Effect.catchEager, which no list names',
    },
    {
      code: withProcess("const run = Effect.scopedWith((scope) => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the callback of Effect.scopedWith',
    },
    {
      code: withProcess("const run = Effect.whileLoop({ body: () => ChildProcess.make('x', { stdin: 'ignore' }), step: log, while: () => ok });"),
      errors: [ERROR],
      name: 'a command returned by the body of Effect.whileLoop',
    },
    {
      code: withProcess("const run = Effect.provideService(Tag)(ChildProcess.make('x', { stdin: 'ignore' }), service);"),
      errors: [ERROR],
      name: 'a command given as the effect of a curried provideService',
    },
  ],
  valid: [
    {
      code: withProcess("const run = Effect.annotateSpans(first, 'command', ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held as the annotation of Effect.annotateSpans',
    },
    {
      code: withProcess("const run = Effect.annotateLogsScoped({ command: ChildProcess.make('x', { stdin: 'ignore' }) });"),
      name: 'a command held as the annotation of Effect.annotateLogsScoped',
    },
    {
      code: withProcess("const run = Effect.sync(() => ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command computed by the callback of Effect.sync',
    },
    {
      code: withProcess("const run = Effect.map(first, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command returned as the new value by the callback of Effect.map',
    },
    {
      code: withProcess("const run = Effect.all({ make: () => ChildProcess.make('x', { stdin: 'ignore' }) });"),
      name: 'a function holding a command in the struct of Effect.all',
    },
    {
      code: withProcess("const run = Effect.provideService(Tag)(ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command given as the implementation of a curried provideService',
    },
    {
      code: withProcess("const run = Effect.match(first, { onFailure: log, onSuccess: () => ChildProcess.make('x', { stdin: 'ignore' }) });"),
      name: 'a command folded into the value by a case of Effect.match',
    },
    {
      code: withProcess("const run = Effect.zipWith(first, second, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command combined into the value by Effect.zipWith',
    },
    {
      code: withProcess("const run = first.pipe(Effect.mapEager(() => ChildProcess.make('x', { stdin: 'ignore' })));"),
      name: 'a command returned as the new value by Effect.mapEager',
    },
    {
      code: withProcess("const run = first.pipe(Effect.provideService(Tag, ChildProcess.make('x', { stdin: 'ignore' })));"),
      name: 'a command given as the implementation of a data-last provideService',
    },
    {
      code: withProcess("const run = Effect.annotateSpans('command', ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held as the value of a data-last annotateSpans',
    },
    {
      code: withProcess("const run = Effect.filterMap([ChildProcess.make('x', { stdin: 'ignore' })], check);"),
      name: 'a command held among the elements of Effect.filterMap',
    },
  ],
});
