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

ruleTester.run('studio/no-raw-child-process-spawn effect functions', noRawChildProcessSpawn, {
  invalid: [
    {
      code: withProcess("const run = Effect.matchEffect(first, { onFailure: () => ChildProcess.make('x', { stdin: 'ignore' }), onSuccess: log });"),
      errors: [ERROR],
      name: 'a command returned by the onFailure case of Effect.matchEffect',
    },
    {
      code: withProcess("const run = first.pipe(Effect.matchCauseEffect({ onFailure: log, onSuccess: () => ChildProcess.make('x', { stdin: 'ignore' }) }));"),
      errors: [ERROR],
      name: 'a command returned by the onSuccess case of a matchCauseEffect step',
    },
    {
      code: withProcess("const run = Effect.timeoutOrElse(first, { duration: '1 second', orElse: () => ChildProcess.make('x', { stdin: 'ignore' }) });"),
      errors: [ERROR],
      name: 'a command returned by the orElse of Effect.timeoutOrElse',
    },
    {
      code: withProcess("const run = Effect.catchTags(first, { NotFound: () => ChildProcess.make('x', { stdin: 'ignore' }) });"),
      errors: [ERROR],
      name: 'a command returned by a case of Effect.catchTags',
    },
    {
      code: withProcess("const run = Effect.catchReasons(first, 'Error', { Missing: () => ChildProcess.make('x', { stdin: 'ignore' }) }, log);"),
      errors: [ERROR],
      name: 'a command returned by a case of Effect.catchReasons',
    },
    {
      code: withProcess("const run = Effect.all({ a: ChildProcess.make('x', { stdin: 'ignore' }) });"),
      errors: [ERROR],
      name: 'a command in the struct given to Effect.all',
    },
    {
      code: withProcess("const run = Effect.acquireUseRelease(acquire, () => ChildProcess.make('x', { stdin: 'ignore' }), release);"),
      errors: [ERROR],
      name: 'a command returned by the use callback of Effect.acquireUseRelease',
    },
    {
      code: withProcess("const run = Effect.acquireUseRelease(acquire, use, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the release callback of Effect.acquireUseRelease',
    },
    {
      code: withProcess("const run = Effect.acquireRelease(acquire, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the release callback of Effect.acquireRelease',
    },
    {
      code: withProcess("const run = Effect.catchFilter(first, filter, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the handler of Effect.catchFilter',
    },
    {
      code: withProcess("const run = Effect.catchCauseFilter(first, filter, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the handler of Effect.catchCauseFilter',
    },
    {
      code: withProcess("const run = Effect.catchReason(first, 'Error', 'Missing', () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the handler of Effect.catchReason',
    },
    {
      code: withProcess("const run = Effect.tapErrorTag(first, 'Error', () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the callback of Effect.tapErrorTag',
    },
    {
      code: withProcess("const run = Effect.onInterrupt(first, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the finalizer of Effect.onInterrupt',
    },
    {
      code: withProcess("const run = Effect.uninterruptibleMask(() => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the callback of Effect.uninterruptibleMask',
    },
    {
      code: withProcess("const run = Effect.filter(items, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the predicate of Effect.filter',
    },
    {
      code: withProcess("const run = Effect.findFirst(items, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the predicate of Effect.findFirst',
    },
    {
      code: withProcess("const run = Effect.reduce(items, () => zero, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the step of Effect.reduce',
    },
    {
      code: withProcess("const run = Effect.partition(items, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the callback of Effect.partition',
    },
    {
      code: withProcess("const run = Effect.validate(items, () => ChildProcess.make('x', { stdin: 'ignore' }));"),
      errors: [ERROR],
      name: 'a command returned by the callback of Effect.validate',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, (ok) => { if (ok) { return ChildProcess.make('x', { stdin: 'ignore' }); } return other; });"),
      errors: [ERROR],
      name: 'a command returned from an if branch',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, () => { if (ok) { return other; } else { return ChildProcess.make('x', { stdin: 'ignore' }); } });"),
      errors: [ERROR],
      name: 'a command returned from an else branch',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, () => { try { return ChildProcess.make('x', { stdin: 'ignore' }); } catch { return other; } });"),
      errors: [ERROR],
      name: 'a command returned from a try block',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, () => { try { return other; } catch { return ChildProcess.make('x', { stdin: 'ignore' }); } });"),
      errors: [ERROR],
      name: 'a command returned from a catch block',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, (kind) => { switch (kind) { case 'a': return ChildProcess.make('x', { stdin: 'ignore' }); default: return other; } });"),
      errors: [ERROR],
      name: 'a command returned from a switch case',
    },
    {
      code: withProcess("const run = Effect.as(ChildProcess.make('x', { stdin: 'ignore' }), value);"),
      errors: [ERROR],
      name: 'a command given as the effect of a data-first Effect.as',
    },
    {
      code: withProcess("const run = Effect.annotateLogs(ChildProcess.make('x', { stdin: 'ignore' }), 'key', value);"),
      errors: [ERROR],
      name: 'a command given as the effect of Effect.annotateLogs',
    },
    {
      code: withProcess("const run = Effect.provideService(ChildProcess.make('x', { stdin: 'ignore' }), Tag, service);"),
      errors: [ERROR],
      name: 'a command given as the effect of a data-first provideService',
    },
  ],
  valid: [
    {
      code: withProcess("const run = Effect.as(first, ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held as the value of a data-first Effect.as',
    },
    {
      code: withProcess("const run = first.pipe(Effect.as(ChildProcess.make('x', { stdin: 'ignore' })));"),
      name: 'a command held as the value of a data-last Effect.as',
    },
    {
      code: withProcess("const run = Effect.succeedSome(ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held by Effect.succeedSome',
    },
    {
      code: withProcess("const run = Effect.fromNullishOr(ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held by Effect.fromNullishOr',
    },
    {
      code: withProcess("const run = Effect.isEffect(ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command given to Effect.isEffect',
    },
    {
      code: withProcess("const run = Effect.provideService(first, Tag, ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held as the service of a data-first provideService',
    },
    {
      code: withProcess("const run = first.pipe(Effect.provideService(Tag, ChildProcess.make('x', { stdin: 'ignore' })));"),
      name: 'a command held as the service of a data-last provideService',
    },
    {
      code: withProcess("const run = Effect.annotateLogs(first, 'key', ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held as the value of Effect.annotateLogs',
    },
    {
      code: withProcess("const run = Effect.annotateLogs(first, { key: ChildProcess.make('x', { stdin: 'ignore' }) });"),
      name: 'a command held in the values of Effect.annotateLogs',
    },
    {
      code: withProcess("const run = first.pipe(Effect.annotateLogs('key', ChildProcess.make('x', { stdin: 'ignore' })));"),
      name: 'a command held as the value of a data-last annotateLogs',
    },
    {
      code: withProcess("const run = Effect.annotateCurrentSpan('key', ChildProcess.make('x', { stdin: 'ignore' }));"),
      name: 'a command held as the value of Effect.annotateCurrentSpan',
    },
    {
      code: withProcess('const run = Effect.all({ a: first }, { concurrency: 2 });'),
      name: 'a struct of effects with no command',
    },
    {
      code: withProcess("const run = Effect.filter([ChildProcess.make('x', { stdin: 'ignore' })], isRunnable);"),
      name: 'a command among the elements of Effect.filter',
    },
    {
      code: withProcess("const run = Effect.forEach([ChildProcess.make('x', { stdin: 'ignore' })], (command) => runProcess(command));"),
      name: 'a command among the elements of Effect.forEach',
    },
    {
      code: withProcess("const run = Effect.reduce(items, () => ChildProcess.make('x', { stdin: 'ignore' }), step);"),
      name: 'a command returned by the zero of Effect.reduce',
    },
    {
      code: withProcess('const run = Effect.matchEffect(first, { onFailure: log, onSuccess: other });'),
      name: 'match cases that return no command',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, () => { const run = () => { return ChildProcess.make('x', { stdin: 'ignore' }); }; return other; });"),
      name: 'a command returned by a function declared in the callback',
    },
    {
      code: withProcess("const run = Effect.flatMap(first, () => { if (ok) { return other; } return runProcess(ChildProcess.make('x', { stdin: 'ignore' })); });"),
      name: 'a command given to the primitive in a nested return',
    },
  ],
});
