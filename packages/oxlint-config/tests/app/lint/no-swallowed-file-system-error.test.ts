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
      code: 'const names = fileSystem.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));',
      errors: [ERROR],
      name: 'readDirectory piped into orElseSucceed',
    },
    {
      code: 'const text = pipe(fileSystem.readFileString(file), Effect.orElseSucceed(() => ""));',
      errors: [ERROR],
      name: 'a pipe() of a read into orElseSucceed',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.orElse(() => Effect.succeed("")));',
      errors: [ERROR],
      name: 'orElse',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(() => Effect.succeed("")));',
      errors: [ERROR],
      name: 'an untagged catch',
    },
    {
      code: 'const text = Effect.orElseSucceed(fileSystem.readFileString(file), () => "");',
      errors: [ERROR],
      name: 'orElseSucceed data-first',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const names = this.fileSystem.readDirectory(folder).pipe(Fx.orElseSucceed(Array.empty<string>));",
      errors: [ERROR],
      name: 'a fileSystem member and an aliased import',
    },
  ],
  valid: [
    "const names = fileSystem.readDirectory(folder).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed([])));",
    'const names = fileSystem.readDirectory(folder).pipe(Effect.mapError(toFailure));',
    "const names = fileSystem.readDirectory(folder).pipe(Effect.catchTag('PlatformError', recover));",
    'const found = fileSystem.exists(file).pipe(Effect.orElseSucceed(Function.constFalse));',
    'const quiet = load().pipe(Effect.orElseSucceed(() => none));',
    'const names = other.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));',
    "import { Effect } from 'other'; const names = fileSystem.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));",
  ],
});
