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
 * The option naming an imported logging helper by its name alone.
 */
const LOGGING = [
  {
    loggingHandlers: ['logNotRemoved'],
  },
];

/**
 * The option naming an imported logging helper with the module it comes from.
 */
const LOGGING_FROM = [
  {
    loggingHandlers: [
      {
        from: './log.ts',
        name: 'logNotRemoved',
      },
    ],
  },
];

// A logging helper imported from another module is not read, so the option names it (#1494).
ruleTester.run('house/no-swallowed-file-system-error, imported logging helpers', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError(logNotRemoved), Effect.ignore);`,
      errors: [ERROR],
      name: 'an imported helper the option does not name',
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError(logNotRemoved), Effect.ignore);`,
      errors: [ERROR],
      name: 'an imported helper with an option that names another',
      options: [
        {
          loggingHandlers: ['other'],
        },
      ],
    },
    {
      code: `const logNotRemoved = (error) => Effect.void; const text = ${READ}.pipe(Effect.tapError(logNotRemoved), Effect.ignore);`,
      errors: [ERROR],
      name: 'a local function of the named name, which no import binds',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './elsewhere.ts'; const text = ${READ}.pipe(Effect.tapError(logNotRemoved), Effect.ignore);`,
      errors: [ERROR],
      name: 'an imported helper of the named name from another module',
      options: LOGGING_FROM,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError((error) => { logNotRemoved(error); return Effect.void; }), Effect.ignore);`,
      errors: [ERROR],
      name: 'a helper the handler calls without returning it',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError((error) => { if (loud) { return logNotRemoved(error); } return Effect.void; }), Effect.ignore);`,
      errors: [ERROR],
      name: 'a helper the handler returns on one path only',
      options: LOGGING,
    },
  ],
  valid: [
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError(logNotRemoved), Effect.ignore);`,
      name: 'an imported helper the option names, passed as the handler',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError(logNotRemoved(folder)), Effect.ignore);`,
      name: 'an imported helper the option names, called to make the handler',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError((error) => logNotRemoved(folder, error)), Effect.option);`,
      name: 'an imported helper the option names, called in the handler',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved as note } from './log.ts'; const text = ${READ}.pipe(Effect.tapError(note), Effect.ignore);`,
      name: 'an imported helper under another local name',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const note = (error) => logNotRemoved(error); const text = ${READ}.pipe(Effect.tapError(note), Effect.ignore);`,
      name: 'a local function that calls the imported helper',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = Effect.tapError(${READ}, logNotRemoved).pipe(Effect.ignore);`,
      name: 'an imported helper the option names, data-first',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapErrorTag('PlatformError', logNotRemoved), Effect.ignore);`,
      name: 'an imported helper the option names, in a tapErrorTag',
      options: LOGGING,
    },
    {
      code: `import { logNotRemoved } from './log.ts'; const text = ${READ}.pipe(Effect.tapError(logNotRemoved), Effect.ignore);`,
      name: 'an imported helper named with its module',
      options: LOGGING_FROM,
    },
  ],
});

/**
 * The option naming a failing handler factory with the module it comes from.
 */
const FACTORIES_FROM = [
  {
    failingHandlerFactories: [
      {
        from: '#src/failures.ts',
        name: 'failedWith',
      },
      'bare',
    ],
  },
];

// A factory entry may name its module too, so that an unrelated import of the same name is not trusted (#1501).
ruleTester.run('house/no-swallowed-file-system-error, handler factories named with their module', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `import { failedWith } from './other.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      errors: [ERROR],
      name: 'an imported factory of the named name from another module',
      options: FACTORIES_FROM,
    },
    {
      code: `import { failedWith } from '#src/failures.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      errors: [ERROR],
      name: 'an imported factory the option names with another module',
      options: [
        {
          failingHandlerFactories: [
            {
              from: './elsewhere.ts',
              name: 'failedWith',
            },
          ],
        },
      ],
    },
  ],
  valid: [
    {
      code: `import { failedWith } from '#src/failures.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      name: 'an imported factory from the named module',
      options: FACTORIES_FROM,
    },
    {
      code: `import { bare } from './anywhere.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', bare('Could not read')));`,
      name: 'a bare name still matches an import from any module',
      options: FACTORIES_FROM,
    },
  ],
});
