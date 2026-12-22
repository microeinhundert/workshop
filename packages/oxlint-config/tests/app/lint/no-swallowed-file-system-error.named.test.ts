import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

ruleTester.run('house/no-swallowed-file-system-error', noSwallowedFileSystemError, {
  invalid: [
    {
      code: "const unresolved = () => Effect.succeed(Option.none()); const text = fileSystem.realPath(file).pipe(Effect.catchReasons('PlatformError', { NotFound: unresolved, Unknown: unresolved }));",
      errors: [ERROR],
      name: 'a recovering handler for the Unknown reason',
    },
    {
      code: "const unresolved = Function.constant(Effect.succeed(Option.none())); const text = fileSystem.realPath(file).pipe(Effect.catchReasons('PlatformError', { Unknown: unresolved }));",
      errors: [ERROR],
      name: 'a constant function for the Unknown reason',
    },
    {
      code: 'function emptied() { return Effect.succeed(""); } const text = fileSystem.readFileString(file).pipe(Effect.catch(emptied));',
      errors: [ERROR],
      name: 'a function declaration',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(Function.constant(Effect.succeed(""))));',
      errors: [ERROR],
      name: 'a constant function in place',
    },
    {
      code: "const handlers = { Unknown: () => Effect.succeed('') }; const text = fileSystem.readFileString(file).pipe(Effect.catchReasons('PlatformError', handlers));",
      errors: [ERROR],
      name: 'a table of handlers',
    },
    {
      code: 'const emptied = Effect.catch(() => Effect.succeed("")); const text = fileSystem.readFileString(file).pipe(emptied);',
      errors: [ERROR],
      name: 'a whole recovery',
    },
    {
      code: 'const blank = () => ""; const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: blank, onSuccess: parse }));',
      errors: [ERROR],
      name: 'a blind onFailure of a match',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: (_error) => "", onSuccess: parse }));',
      errors: [ERROR],
      name: 'an onFailure of a match that never reads its parameter',
    },
  ],
  valid: [
    {
      code: 'const refused = (error) => Effect.fail(toFailure(error)); const text = fileSystem.readFileString(file).pipe(Effect.catch(refused));',
      name: 'a handler that fails again',
    },
    {
      code: 'const refused = (error) => Effect.fail(toFailure(error)); const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => refused(error)));',
      name: 'a handler that calls a function of the file that fails',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.logWarning(error).pipe(Effect.andThen(Effect.fail(error)))));',
      name: 'a handler that logs and fails again',
    },
    {
      code: "import { Refused } from './read-failures.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch((cause) => Refused.make({ cause })));",
      name: 'a handler that returns a new failure',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.matchEffect({ onFailure: Function.constant(Effect.fail(missing)), onSuccess: parse }));',
      name: 'a constant function of an effect that fails',
    },
    {
      code: "const absent = () => Effect.succeed(''); const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'NotFound', absent));",
      name: 'a recovering handler for the reason that is meant',
    },
    {
      code: "import { unresolved } from './unresolved.ts'; const text = fileSystem.realPath(file).pipe(Effect.catchReasons('PlatformError', { Unknown: unresolved }));",
      name: 'a gap on purpose: an imported handler, which the file does not show',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(Effect.fnUntraced(function* () { return ""; })));',
      name: 'a gap on purpose: a handler that is a generator, whose body the rule does not read',
    },
    {
      code: 'const read = (recover) => fileSystem.readFileString(file).pipe(Effect.catch(recover));',
      name: 'a gap on purpose: a handler that is a parameter',
    },
  ],
});
