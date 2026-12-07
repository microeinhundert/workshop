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
 * A handler that maps the failure instead of recovering it.
 */
const FAIL = '(error) => Effect.fail(toFailure(error))';

// The fallback (the last, optional argument) of a catch handler answers every error the handler does not name, so a
// recovering one drops the `PlatformError`, or the reasons of it, that the handler left (#1495).
ruleTester.run('house/no-swallowed-file-system-error, the fallback of a catch handler', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `const text = ${READ}.pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''), () => Effect.succeed('')));`,
      errors: [ERROR],
      name: 'catchReason whose fallback recovers the other reasons',
    },
    {
      code: `const text = Effect.catchReason(${READ}, 'PlatformError', 'NotFound', () => Effect.succeed(''), () => Effect.succeed(''));`,
      errors: [ERROR],
      name: 'catchReason whose fallback recovers the other reasons, data-first',
    },
    {
      code: `const text = ${READ}.pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeed('') }, () => Effect.succeed('')));`,
      errors: [ERROR],
      name: 'catchReasons whose fallback recovers the other reasons',
    },
    {
      code: `const text = Effect.catchReasons(${READ}, 'PlatformError', { NotFound: () => Effect.succeed('') }, () => Effect.succeed(''));`,
      errors: [ERROR],
      name: 'catchReasons whose fallback recovers the other reasons, data-first',
    },
    {
      code: `const text = ${READ}.pipe(Effect.catchTag('ParseError', ${FAIL}, () => Effect.succeed('')));`,
      errors: [ERROR],
      name: 'catchTag of another tag whose fallback recovers the PlatformError',
    },
    {
      code: `const text = Effect.catchTag(${READ}, 'ParseError', ${FAIL}, () => Effect.succeed(''));`,
      errors: [ERROR],
      name: 'catchTag of another tag whose fallback recovers the PlatformError, data-first',
    },
    {
      code: `const text = ${READ}.pipe(Effect.catchTag(['ParseError', 'OtherError'], ${FAIL}, () => Effect.succeed('')));`,
      errors: [ERROR],
      name: 'catchTag of several other tags whose fallback recovers the PlatformError',
    },
    {
      code: `const text = ${READ}.pipe(Effect.catchTags({ ParseError: ${FAIL} }, () => Effect.succeed('')));`,
      errors: [ERROR],
      name: 'catchTags without a PlatformError key whose fallback recovers',
    },
    {
      code: `const text = Effect.catchTags(${READ}, { ParseError: ${FAIL} }, () => Effect.succeed(''));`,
      errors: [ERROR],
      name: 'catchTags without a PlatformError key whose fallback recovers, data-first',
    },
    {
      code: `const text = ${READ}.pipe(Effect.catchTag(['PlatformError'], () => Effect.succeed('')));`,
      errors: [ERROR],
      name: 'catchTag of an array of tags holding PlatformError',
    },
    {
      code: `const text = Effect.catchTag(${READ}, ['ParseError', 'PlatformError'], () => Effect.succeed(''));`,
      errors: [ERROR],
      name: 'catchTag of an array of tags holding PlatformError, data-first',
    },
  ],
  valid: [
    `const text = ${READ}.pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''), ${FAIL}));`,
    `const text = Effect.catchReason(${READ}, 'PlatformError', 'NotFound', () => Effect.succeed(''), ${FAIL});`,
    `const text = ${READ}.pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed('')));`,
    `const text = Effect.catchReason(${READ}, 'PlatformError', 'Unknown', ${FAIL});`,
    `const text = Effect.catchReasons(${READ}, 'PlatformError', { NotFound: () => Effect.succeed(''), Unknown: ${FAIL} });`,
    `const text = ${READ}.pipe(Effect.catchReason('Other', 'NotFound', () => Effect.succeed(''), () => Effect.succeed('')));`,
    `const text = ${READ}.pipe(Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeed('') }, ${FAIL}));`,
    `const text = Effect.catchReasons(${READ}, 'PlatformError', { NotFound: () => Effect.succeed('') }, ${FAIL});`,
    `const text = ${READ}.pipe(Effect.catchTag('ParseError', ${FAIL}, ${FAIL}));`,
    `const text = ${READ}.pipe(Effect.catchTag('ParseError', ${FAIL}));`,
    `const text = ${READ}.pipe(Effect.catchTag('ParseError', ${FAIL}, undefined));`,
    `const text = ${READ}.pipe(Effect.catchTag('PlatformError', ${FAIL}, () => Effect.succeed('')));`,
    `const text = ${READ}.pipe(Effect.catchTag(['PlatformError'], ${FAIL}));`,
    `const text = ${READ}.pipe(Effect.catchTags({ PlatformError: ${FAIL}, ParseError: () => Effect.succeed('') }, () => Effect.succeed('')));`,
    `const text = ${READ}.pipe(Effect.catchTags(handlers, () => Effect.succeed('')));`,
  ],
});
