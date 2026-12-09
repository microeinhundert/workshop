import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

/**
 * The diagnostic of a recovery after `exists`, which has mapped `NotFound` to `false` already.
 */
const EXISTS_ERROR = {
  messageId: 'swallowedExistsError',
};

ruleTester.run('house/no-swallowed-file-system-error', noSwallowedFileSystemError, {
  invalid: [
    {
      code: 'const found = fileSystem.exists(file).pipe(Effect.orElseSucceed(Function.constFalse));',
      errors: [EXISTS_ERROR],
      name: 'orElseSucceed after exists',
    },
    {
      code: 'const found = Effect.orElseSucceed(fileSystem.exists(file), () => false);',
      errors: [EXISTS_ERROR],
      name: 'orElseSucceed called data-first on exists',
    },
    {
      code: 'const found = this.fileSystem.exists(file).pipe(Effect.catch(() => Effect.succeed(false)));',
      errors: [EXISTS_ERROR],
      name: 'a recovering catch after exists',
    },
    {
      code: 'const names = fileSystem.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));',
      errors: [ERROR],
      name: 'orElseSucceed in a method pipe',
    },
    {
      code: 'const text = pipe(fileSystem.readFileString(file), Effect.orElseSucceed(() => ""));',
      errors: [ERROR],
      name: 'orElseSucceed in pipe()',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const names = this.fileSystem.readDirectory(folder).pipe(Fx.orElseSucceed(Array.empty<string>));",
      errors: [ERROR],
      name: 'a fileSystem member and an aliased import',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.option);',
      errors: [ERROR],
      name: 'Effect.option as a step',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.ignore);',
      errors: [ERROR],
      name: 'Effect.ignore as a step',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.ignoreCause);',
      errors: [ERROR],
      name: 'Effect.ignoreCause as a step',
    },
    {
      code: 'const run = Effect.gen(function* () { return yield* fileSystem.remove(file).pipe(Effect.ignore); });',
      errors: [ERROR],
      name: 'a yield* of a pipe in Effect.gen',
    },
    {
      code: 'const text = Effect.orElseSucceed(fileSystem.readFileString(file), () => "");',
      errors: [ERROR],
      name: 'orElseSucceed data-first',
    },
    {
      code: 'const text = Effect.option(fileSystem.readFileString(file));',
      errors: [ERROR],
      name: 'option data-first',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(() => Effect.succeed("")));',
      errors: [ERROR],
      name: 'an untagged catch',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(() => { return Effect.succeed(""); }));',
      errors: [ERROR],
      name: 'an untagged catch with a block',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(function () { return Effect.succeed(""); }));',
      errors: [ERROR],
      name: 'an untagged catch with a function expression',
    },
    {
      code: 'const text = Effect.catch(fileSystem.readFileString(file), () => Effect.succeed(""));',
      errors: [ERROR],
      name: 'catch data-first',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: () => "", onSuccess: parse }));',
      errors: [ERROR],
      name: 'match with a blind onFailure',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.matchEffect({ onFailure: Function.constFalse, onSuccess: parse }));',
      errors: [ERROR],
      name: 'matchEffect with a constant onFailure',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: Function.constant(""), onSuccess: parse }));',
      errors: [ERROR],
      name: 'match with Function.constant',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchTag of PlatformError',
    },
    {
      code: "const text = Effect.catchTag(fileSystem.readFileString(file), 'PlatformError', () => Effect.succeed(''));",
      errors: [ERROR],
      name: 'catchTag data-first',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ PlatformError: () => Effect.succeed('') }));",
      errors: [ERROR],
      name: 'catchTags of PlatformError',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'Unknown', () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchReason of the Unknown reason',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchReasons('PlatformError', { Unknown: () => Effect.succeed('') }));",
      errors: [ERROR],
      name: 'catchReasons holding Unknown',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', (error) => Effect.logWarning(error).pipe(Effect.as(''))));",
      errors: [ERROR],
      name: 'a catchTag handler that logs and recovers',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('SchemaError', (error) => Effect.fail(error), () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a recovering orElse of catchTag, handed the PlatformError',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''), () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a recovering orElse of catchReason, handed the other reasons',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'Unknown', (reason, error) => Effect.fail(error), () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a recovering orElse of catchReason of Unknown, handed the mapped reasons',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ Other: () => Effect.succeed('') }, () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a recovering orElse of catchTags',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchEager(() => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchEager',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.matchEager({ onFailure: () => "", onSuccess: parse }));',
      errors: [ERROR],
      name: 'matchEager with a blind onFailure',
    },
  ],
  valid: [
    'const found = fileSystem.exists(file);',
    'const found = fileSystem.exists(file).pipe(Effect.mapError(toFailure));',
    'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.fail(toFailure(error))));',
    'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => { return Effect.die(error); }));',
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', (error) => Effect.fail(toFailure(error))));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', failedWith('step')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('SchemaError', () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ Other: () => Effect.succeed('') }));",
    'const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ PlatformError: (error) => Effect.fail(toFailure(error)) }));',
    "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeed('') }));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'Unknown', (error) => Effect.fail(toFailure(error))));",
    'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: (error) => describe(error), onSuccess: parse }));',
    'const text = fileSystem.readFileString(file).pipe(Effect.matchEffect({ onFailure: () => Effect.fail(new Missing()), onSuccess: parse }));',
    'const text = fileSystem.readFileString(file).pipe(Effect.mapError(toFailure));',
    'const text = fileSystem.readFileString(file).pipe(Effect.exit);',
    'const text = fileSystem.readFileString(file).pipe(Effect.mapError(toFailure), Effect.option);',
    'const text = readFile(file).pipe(Effect.orElseSucceed(() => ""));',
    'const names = other.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));',
    "import { Effect } from 'other'; const names = fileSystem.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));",
    'const quiet = load().pipe(Effect.orElseSucceed(() => none));',
    'const names = fileSystem.readDirectory(folder);',
    "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => { if (error.reason._tag === 'NotFound') { return Effect.succeed(''); } return Effect.fail(error); }));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag(['PlatformError', 'Other'], (error) => Effect.fail(error), () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag(tag, (error) => Effect.fail(error), () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ ...handlers }, () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => error.reason._tag === 'NotFound' ? Effect.succeed('') : Effect.fail(error)));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => (isMissing(error) && Effect.succeed('')) || Effect.failSync(() => error)));",
    'const text = fileSystem.readFileString(file).pipe(Effect.catch((error) => Effect.failCause(Cause.fail(error))));',
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', (error) => Effect.fail(toFailure(error)), () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''), (reason, error) => Effect.fail(error)));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeed('') }, (reason, error) => Effect.fail(error)));",
  ],
});
