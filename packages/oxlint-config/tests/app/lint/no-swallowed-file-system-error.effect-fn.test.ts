import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedByEffectFn',
};

// A swallowing step after the generator body of `Effect.fn` recovers the failure of every file system call in it (#1487).
ruleTester.run('house/no-swallowed-file-system-error, steps after an Effect.fn body', noSwallowedFileSystemError, {
  invalid: [
    {
      code: "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); }, Effect.orElseSucceed(Function.constFalse));",
      errors: [ERROR],
      name: 'orElseSucceed after an Effect.fn body that reads a file',
    },
    {
      code: 'const read = Effect.fnUntraced(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); }, Effect.ignore);',
      errors: [ERROR],
      name: 'a bare ignore after an Effect.fnUntraced body',
    },
    {
      code: "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; yield* files.remove(file); yield* files.remove(file); }, Effect.map(Function.constVoid), Effect.option);",
      errors: [ERROR],
      name: 'one report for the swallowing step among several, whatever the number of calls',
    },
    {
      code: 'const read = Effect.fn(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); }, Effect.catch(() => Effect.succeed(false)));',
      errors: [ERROR],
      name: 'an Effect.fn without a name',
    },
  ],
  valid: [
    "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); }, Effect.mapError(toTyped));",
    "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); }, Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed('')));",
    "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); }, Effect.catch((error) => Effect.fail(error)));",
    "const read = Effect.fn('read')(function* (file) { return yield* other(file); }, Effect.orElseSucceed(Function.constFalse));",
    "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.exists(file); }, Effect.orElseSucceed(Function.constFalse));",
    "const read = Effect.fn('read')(function* (file) { const load = () => fileSystem.readFileString(file); return yield* other(load); }, Effect.orElseSucceed(Function.constFalse));",
    "const read = Effect.fn('read')(function* (file) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(file); });",
  ],
});
