import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

// A helper whose recovery leaves a defect, or may leave a typed failure, is followed (#1499).
ruleTester.run('house/no-swallowed-file-system-error, helpers that may not recover the whole failure', noSwallowedFileSystemError, {
  invalid: [
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => Effect.die(error))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose handler dies, since a caller that discards an exit would drop the defect',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTags({ PlatformError: () => Effect.succeed(''), ...handlers })); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTags names PlatformError but spreads handlers that may replace it',
    },
  ],
  valid: ["const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTags({ PlatformError: () => Effect.succeed('') })); const look = (root) => lockLook(root).pipe(Effect.ignore);"],
});
