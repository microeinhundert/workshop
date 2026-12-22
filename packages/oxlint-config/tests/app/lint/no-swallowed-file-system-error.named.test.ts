import { Array } from 'effect';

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
    {
      code: "import { parse } from './parse.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.gen(function* () { yield* Effect.logWarning(error); return parse(''); })));",
      errors: [ERROR],
      name: 'a handler that logs and then returns a value',
    },
    {
      code: "import { emptyPage } from './pages.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch(() => Effect.succeed(emptyPage(file))));",
      errors: [ERROR],
      name: 'an imported function that only makes the value a handler recovers with',
    },
    {
      code: "import { FileMissing } from './file-failures.ts'; const missingText = (path) => FileMissing.make({ path }).message; const text = fileSystem.readFileString(file).pipe(Effect.catch(() => Effect.succeed(missingText(file))));",
      errors: [ERROR],
      name: 'a helper that only reads the message of a failure it builds',
    },
    {
      code: "import { emptyPage } from './pages.ts'; const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: () => emptyPage(file), onSuccess: parse }));",
      errors: [ERROR],
      name: 'a blind onFailure of a match, which cannot fail whatever it calls',
    },
    ...Array.map(
      [
        'const read = (fallback) => fileSystem.readFileString(file).pipe(Effect.catch(() => fallback));',
        'const read = (fallback) => fileSystem.readFileString(file).pipe(Effect.catch(Function.constant(fallback)));',
        'const text = fileSystem.readFileString(file).pipe(Effect.catch(() => EMPTY));',
        'const text = fileSystem.readFileString(file).pipe(Effect.catch(() => readDefault(file)));',
        "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', () => readDefault(file)));",
        'const text = fileSystem.readFileString(file).pipe(Effect.matchEffect({ onFailure: () => readDefault(file), onSuccess: parse }));',
      ],
      (code) => {
        return {
          code: `import { EMPTY, readDefault } from './defaults.ts'; ${code}`,
          errors: [ERROR],
          name: `a handler that never looks at the error, whatever it returns: ${code}`,
        };
      },
    ),
    ...Array.map(
      [
        "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => report(error).pipe(Effect.as(''))));",
        "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => report(error).pipe(Effect.ignore, Effect.as(''))));",
        "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.as(report(error), '')));",
        "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.gen(function* () { yield* audit.record(error); return ''; })));",
        "const read = (services) => services.fileSystem.readFileString(file).pipe(Effect.catch((error) => services.logger.warn(error).pipe(Effect.as(''))));",
        'const read = (services) => services.fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.andThen(report(error), services.fallback)));',
        'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.andThen(report(error), EMPTY)));',
      ],
      (code) => {
        return {
          code: `import { audit, EMPTY, report } from './audit.ts'; ${code}`,
          errors: [ERROR],
          name: `a handler that hands the error on and ends with something else: ${code}`,
        };
      },
    ),
  ],
  valid: [
    ...Array.map(
      [
        "(error) => Effect.gen(function* () { if (isMissing(error)) { return ''; } return yield* error; })",
        "(error) => Effect.gen(function* () { if (!isMissing(error)) { yield* error; } return ''; })",
        "(error) => (isMissing(error) ? Effect.succeed('') : refuse(error))",
        "(error) => refuse(error).pipe(Effect.withSpan('refuse'))",
        '(error) => pipe(error, refuse)',
        '(error) => Effect.tap(refuse(error), count)',
        '(error) => Effect.gen(function* () { const refused = yield* refuse(error); return refused; })',
        '(error) => Effect.flatMap(Effect.logError(error), () => refuse(error))',
      ],
      (handler) => {
        return {
          code: `import { count, refuse } from './refuse.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch(${handler}));`,
          name: `a handler that ends with the error or with what an imported function makes: ${handler}`,
        };
      },
    ),
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.gen(function* () { yield* Effect.logError(error); return yield* error; })));',
      name: 'a handler that logs and yields the error again',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => (isMissing(error) ? Effect.succeed("") : error)));',
      name: 'a handler that returns the error itself, which is an effect that fails',
    },
    {
      code: "import { refuse } from './refuse.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => refuse(file, error)));",
      name: 'a handler that returns what an imported function makes, which the file does not show',
    },
    {
      code: "import * as failures from './failures.ts'; const text = [fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.logError(error).pipe(Effect.andThen(failures.refuse(error))))), fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.gen(function* () { return yield* failures.refuse(error); })))];",
      name: 'a handler that runs what an imported function makes, after a log and in a generator',
    },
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
