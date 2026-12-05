import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

// The `Unknown` reason of a `PlatformError` is every errno the adapter does not map, so recovering it reads a real failure as an ordinary answer (#1305).
ruleTester.run('house/no-swallowed-file-system-error, the Unknown reason', noSwallowedFileSystemError, {
  invalid: [
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'Unknown', () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchReason of the Unknown reason',
    },
    {
      code: "const link = fileSystem.readLink(file).pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeedNone, Unknown: Function.constant(Effect.succeedNone) }));",
      errors: [ERROR],
      name: 'catchReasons whose Unknown handler is a constant',
    },
    {
      code: "const text = Effect.catchReason(fileSystem.readFileString(file), 'PlatformError', 'Unknown', () => Effect.succeed(''));",
      errors: [ERROR],
      name: 'catchReason of the Unknown reason, data-first',
    },
    {
      code: "const link = Effect.catchReasons(fileSystem.readLink(file), 'PlatformError', { Unknown: () => Effect.succeedNone });",
      errors: [ERROR],
      name: 'catchReasons with an Unknown key, data-first',
    },
  ],
  valid: [
    "const names = fileSystem.readDirectory(folder).pipe(Effect.catchReason('PlatformError', 'Unknown', (reason) => Effect.fail(toFailure(reason))));",
    "const link = fileSystem.readLink(file).pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeedNone, Unknown: (reason) => Effect.fail(toFailure(reason)) }));",
    "const link = fileSystem.readLink(file).pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeedNone }));",
    "const text = load().pipe(Effect.catchReason('PlatformError', 'Unknown', () => Effect.succeed('')));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchReason('Other', 'Unknown', () => Effect.succeed('')));",
  ],
});
