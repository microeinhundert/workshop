import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

/**
 * A file system call that fails with a `PlatformError`.
 */
const READ = 'fileSystem.readFileString(file)';

// A step before a swallow exempts it only where it logs the failure (#1492): a `tapError` whose handler reaches an
// `Effect.log*` call in what it returns, and nothing else; a `mapError` still leaves the swallow to drop the mapped failure.
ruleTester.run('house/no-swallowed-file-system-error, tapError and mapError before a swallow', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `const text = ${READ}.pipe(Effect.tapError(() => Effect.void), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that does nothing before ignore',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError((error) => record(error)), Effect.option);`,
      errors: [ERROR],
      name: 'a tapError that calls a function that is not a log before option',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError((error) => { Effect.logWarning(error); return Effect.void; }), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError whose log is not in what it returns',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError(report), Effect.orElseSucceed(Function.constFalse));`,
      errors: [ERROR],
      name: 'a tapError given a function the rule cannot read',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError(() => Effect.void), Effect.mapError(toFailure), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError and a mapError before ignore',
    },
    {
      code: `const text = ${READ}.pipe(Effect.mapError(toFailure), Effect.orElseSucceed(Function.constFalse));`,
      errors: [ERROR],
      name: 'mapError before orElseSucceed',
    },
    {
      code: `const text = ${READ}.pipe(Effect.mapError(toFailure), Effect.map(parse), Effect.ignore);`,
      errors: [ERROR],
      name: 'mapError and map before ignore',
    },
    {
      code: `const text = ${READ}.pipe(Effect.mapError(toFailure), Effect.exit, Effect.asVoid);`,
      errors: [ERROR],
      name: 'mapError before an exit whose value is discarded',
    },
    {
      code: `const note = (error) => Effect.void; const text = ${READ}.pipe(Effect.tapError((error) => note(error)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that calls a function of the module that logs nothing',
    },
    {
      code: `import { note } from './note.ts'; const text = ${READ}.pipe(Effect.tapError((error) => note(error)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that calls an imported function, which is not read',
    },
    {
      code: `const loop = (error) => loop(error); const text = ${READ}.pipe(Effect.tapError((error) => loop(error)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that calls a function that calls itself',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.mapError(toFailure), Effect.ignore);',
      errors: [ERROR],
      name: 'mapError before ignore: the mapped failure is still dropped',
    },
    {
      code: 'const run = Effect.gen(function* () { const files = yield* FileSystem.FileSystem; return yield* files.realPath(file).pipe(Effect.mapError(toFailure), Effect.option); });',
      errors: [ERROR],
      name: 'mapError before option in a generator',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.mapError(toFailure), Effect.option);',
      errors: [ERROR],
      name: 'mapError before option',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError((error) => Effect.logDebug(error)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that logs at debug, which the default level drops',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError((error) => Effect.logTrace(error)), Effect.option);`,
      errors: [ERROR],
      name: 'a tapError that logs at trace, which the default level drops',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError((error) => { if (loud) { return Effect.logWarning(error); } return Effect.void; }), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that logs on one of its returned paths',
    },
    {
      code: `const note = (error) => { if (loud) { return Effect.logWarning(error); } return Effect.void; }; const text = ${READ}.pipe(Effect.tapError((error) => note(error)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that calls a function of the module that logs on one path',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapError((error) => loud ? Effect.logWarning(error) : Effect.void), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapError that logs in one branch of a conditional',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapErrorTag('PlatformError', () => Effect.void), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapErrorTag that does nothing before ignore',
    },
    {
      code: `const text = ${READ}.pipe(Effect.tapCause(() => Effect.void), Effect.ignore);`,
      errors: [ERROR],
      name: 'a tapCause that does nothing before ignore',
    },
    {
      code: `const text = ${READ}.pipe(Effect.flatMap(decode), Effect.tapErrorTag('SchemaError', (error) => Effect.logWarning(error)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a logging tapErrorTag of another tag before ignore',
    },
    {
      code: `const text = Effect.tapErrorTag(${READ}, 'SchemaError', (error) => Effect.logWarning(error)).pipe(Effect.ignore);`,
      errors: [ERROR],
      name: 'a logging data-first tapErrorTag of another tag before ignore',
    },
    {
      code: `const text = ${READ}.pipe(Effect.annotateLogs({ file }), Effect.option);`,
      errors: [ERROR],
      name: 'annotateLogs before option',
    },
    {
      code: `const text = ${READ}.pipe(Effect.withSpan('read'), Effect.option);`,
      errors: [ERROR],
      name: 'withSpan before option',
    },
    {
      code: `const text = Effect.mapError(${READ}, toFailure).pipe(Effect.option);`,
      errors: [ERROR],
      name: 'a data-first mapError around the call, piped into option',
    },
    {
      code: `const text = Effect.option(Effect.map(${READ}, parse));`,
      errors: [ERROR],
      name: 'a data-first map around the call, given to option',
    },
    {
      code: `const text = Effect.tapError(${READ}, () => Effect.void).pipe(Effect.ignore);`,
      errors: [ERROR],
      name: 'a data-first tapError that does not log, piped into ignore',
    },
  ],
  valid: [
    `const text = ${READ}.pipe(Effect.tapErrorTag('PlatformError', (error) => Effect.logWarning(error)), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapErrorTag(['SchemaError', 'PlatformError'], (error) => Effect.logWarning(error)), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapCause((cause) => Effect.logWarning(cause)), Effect.ignore);`,
    `const text = Effect.tapError(${READ}, (error) => Effect.logWarning(error)).pipe(Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.annotateLogs({ file }), Effect.withSpan('read'), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => { if (loud) { return Effect.logWarning(error); } return Effect.logError(error); }), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => loud ? Effect.logWarning(error) : Effect.logError(error)), Effect.ignore);`,
    `const note = (error) => Effect.logWarning(error); const text = ${READ}.pipe(Effect.tapError((error) => note(error)), Effect.ignore);`,
    `function note(error) { return Effect.logWarning(error).pipe(Effect.annotateLogs({ file })); } const text = ${READ}.pipe(Effect.tapError((error) => { return note(error); }), Effect.ignore);`,
    `const log = (error) => Effect.logWarning(error); const note = (error) => log(error); const text = ${READ}.pipe(Effect.tapError(note), Effect.ignore);`,
    `const note = (error) => Effect.logWarning(error); const text = ${READ}.pipe(Effect.tapError(note), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => Effect.logWarning('Could not read', error)), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => Effect.logWarning(error).pipe(Effect.annotateLogs({ file }))), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => { return Effect.logError(error); }), Effect.option);`,
    `const text = ${READ}.pipe(Effect.tapError((error) => Effect.gen(function* () { yield* Effect.logWarning(error); })), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.tapError(Effect.logWarning), Effect.ignore);`,
    `const text = ${READ}.pipe(Effect.map(parse), Effect.tapError((error) => Effect.log(error)), Effect.orElseSucceed(Function.constFalse));`,
    `const text = ${READ}.pipe(Effect.mapError(toFailure));`,
    `const text = ${READ}.pipe(Effect.tapError(() => Effect.void), Effect.mapError(toFailure));`,
    `const text = ${READ}.pipe(Effect.tapError(() => Effect.void));`,
    `const text = load().pipe(Effect.mapError(toFailure), Effect.option);`,
  ],
});
