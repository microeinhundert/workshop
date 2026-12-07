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

/**
 * Two functions of the module: `problem` maps the failure, `unmarked` logs it.
 */
const HELPERS = 'const problem = (error) => String(error); const unmarked = (text) => Effect.logWarning(text);';

/**
 * Two functions of the module that log nothing.
 */
const QUIET_HELPERS = 'const problem = (error) => String(error); const unmarked = (text) => Effect.void;';

// A `tapError` handler that pipes the failure into functions of the module logs where one of them does (#1514), so that
// the pipe form `effecttsgo/missed-pipeable-opportunity` asks for is read like the nested call it replaces.
ruleTester.run('house/no-swallowed-file-system-error, handlers that pipe the failure into functions of the module', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `${QUIET_HELPERS} const text = ${READ}.pipe(Effect.tapError((error) => error.pipe(problem, unmarked)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a method pipe into functions that log nothing',
    },
    {
      code: `${QUIET_HELPERS} const text = ${READ}.pipe(Effect.tapError((error) => pipe(error, problem, unmarked)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a function pipe into functions that log nothing',
    },
    {
      code: `${QUIET_HELPERS} const text = ${READ}.pipe(Effect.tapError(Function.flow(problem, unmarked)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a flow of functions that log nothing',
    },
    {
      code: `const unmarked = (text) => { if (loud) { return Effect.logWarning(text); } return Effect.void; }; const problem = (error) => String(error); const text = ${READ}.pipe(Effect.tapError((error) => error.pipe(problem, unmarked)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a pipe into a function that logs on one path',
    },
    {
      code: `${HELPERS} const text = ${READ}.pipe(Effect.tapError((error) => error.pipe(problem, imported)), Effect.ignore);`,
      errors: [ERROR],
      name: 'a pipe into a function imported from another module',
    },
  ],
  valid: [
    `${HELPERS} const text = ${READ}.pipe(Effect.tapError((error) => error.pipe(problem, unmarked)), Effect.ignore);`,
    `${HELPERS} const text = ${READ}.pipe(Effect.tapError((error) => pipe(error, problem, unmarked)), Effect.ignore);`,
    `${HELPERS} const text = ${READ}.pipe(Effect.tapError((error) => Function.pipe(error, problem, unmarked)), Effect.ignore);`,
    `${HELPERS} const text = ${READ}.pipe(Effect.tapError(Function.flow(problem, unmarked)), Effect.ignore);`,
    `${HELPERS} const handler = (error) => error.pipe(problem, unmarked); const text = ${READ}.pipe(Effect.tapError(handler), Effect.ignore);`,
    `${HELPERS} const handler = Function.flow(problem, unmarked); const text = ${READ}.pipe(Effect.tapError(handler), Effect.ignore);`,
    `const problem = (error) => String(error); const text = ${READ}.pipe(Effect.tapError((error) => error.pipe(problem, Effect.logWarning)), Effect.ignore);`,
  ],
});
