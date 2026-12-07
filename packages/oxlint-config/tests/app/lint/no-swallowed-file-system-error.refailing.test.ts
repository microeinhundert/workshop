import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

// A handler that fails again on every path recovers nothing, so it swallows no file system failure (#1171).

/**
 * A file system call that fails with a `PlatformError`.
 */
const READ = 'fileSystem.readFileString(file)';

// A call of a function declared in the same module whose returned function fails again is a handler that fails again (#1488).
ruleTester.run('house/no-swallowed-file-system-error, handler factories', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `const recovered = (value) => () => Effect.succeed(value); const text = ${READ}.pipe(Effect.catchTag('PlatformError', recovered('')));`,
      errors: [ERROR],
      name: 'a factory whose handler recovers',
    },
    {
      code: `const failedWith = (step) => (cause) => Effect.fail(step); const text = ${READ}.pipe(Effect.catchTag('PlatformError', (cause) => failedWith('x')));`,
      errors: [ERROR],
      name: 'a handler that returns the factory without calling its result is a handler that recovers',
    },
    {
      code: `const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      errors: [ERROR],
      name: 'a factory that is not declared in the module',
    },
    {
      code: `const failing = (step) => step === 'a' ? (cause) => Effect.fail(cause) : (cause) => Effect.succeed(cause); const text = ${READ}.pipe(Effect.catchTag('PlatformError', failing('a')));`,
      errors: [ERROR],
      name: 'a factory that returns a function that recovers on one path',
    },
    {
      code: `const loop = () => loop(); const text = ${READ}.pipe(Effect.catchTag('PlatformError', loop()));`,
      errors: [ERROR],
      name: 'a factory that calls itself',
    },
    {
      code: `const first = () => second(); const second = () => first(); const text = ${READ}.pipe(Effect.catchTag('PlatformError', first()));`,
      errors: [ERROR],
      name: 'factories that call each other',
    },
  ],
  valid: [
    `const failedWith = (step) => (cause) => Effect.fail(\`\${step}: \${cause.message}\`); const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
    `const failedWith = (step) => { return (cause) => { return Effect.fail(step); }; }; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
    `function failedWith(step) { return (cause) => Effect.fail(step); } const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
    `const failedWith = function (step) { return function (cause) { return Effect.fail(step); }; }; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
    `const failedWith = (step) => (cause) => Effect.fail(step); const text = ${READ}.pipe(Effect.catch(failedWith('Could not read')));`,
  ],
});

ruleTester.run('house/no-swallowed-file-system-error, handlers that fail again', noSwallowedFileSystemError, {
  invalid: [
    {
      code: "const moved = fileSystem.rename(from, to).pipe(Effect.catch((error) => { switch (error.reason._tag) { case 'NotFound': return Effect.void; } return Effect.fail(error); }));",
      errors: [ERROR],
      name: 'a catch handler that recovers in a switch branch',
    },
    {
      code: 'const moved = fileSystem.rename(from, to).pipe(Effect.catch((error) => { try { return Effect.fail(error); } catch { return Effect.void; } }));',
      errors: [ERROR],
      name: 'a catch handler that recovers in a catch clause',
    },
    {
      code: 'const moved = fileSystem.rename(from, to).pipe(Effect.catch((error) => { if (!built) { return Effect.fail(error); } return Effect.void; }));',
      errors: [ERROR],
      name: 'a catch handler that recovers on one of its paths',
    },
    {
      code: 'const moved = fileSystem.rename(from, to).pipe(Effect.catch(() => restore.pipe(Effect.andThen(Effect.void))));',
      errors: [ERROR],
      name: 'a catch handler whose pipe ends in a success',
    },
  ],
  valid: [
    'const moved = fileSystem.rename(from, to).pipe(Effect.catch(() => restore.pipe(Effect.andThen(Effect.failCause(cause)))));',
    'const moved = Effect.catch(fileSystem.rename(from, to), (error) => Effect.andThen(restore, Effect.fail(error)));',
    'const moved = fileSystem.rename(from, to).pipe(Effect.catch((error) => { if (!built) { return Effect.fail(error); } return fileSystem.rename(back, from).pipe(Effect.andThen(Effect.fail(error))); }));',
    'const moved = fileSystem.rename(from, to).pipe(Effect.catch((error) => pipe(restore, Effect.andThen(() => Effect.fail(error)))));',
    'const moved = fileSystem.rename(from, to).pipe(Effect.catch((error) => Effect.andThen(restore, Effect.fail(error))));',
  ],
});

// The data-first forms judge their handler as the pipe forms do (#1490).
ruleTester.run('house/no-swallowed-file-system-error, data-first handlers that fail again', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `const text = Effect.catchTag(${READ}, 'PlatformError', () => Effect.succeed(''));`,
      errors: [ERROR],
      name: 'a data-first catchTag whose handler recovers',
    },
    {
      code: `const text = Effect.catchTag(${READ}, 'PlatformError', (error) => { if (error.reason._tag === 'NotFound') { return Effect.succeed(''); } return Effect.fail(error); });`,
      errors: [ERROR],
      name: 'a data-first catchTag whose handler recovers on one path',
    },
    {
      code: `const failedWith = (step) => (cause) => Effect.succeed(step); const text = Effect.catchTag(${READ}, 'PlatformError', failedWith('x'));`,
      errors: [ERROR],
      name: 'a data-first catchTag whose factory recovers',
    },
  ],
  valid: [
    `const text = Effect.catchTag(${READ}, 'PlatformError', (error) => Effect.fail(new ReadFailed({ error })));`,
    `const failedWith = (step) => (cause) => Effect.fail(step); const text = Effect.catchTag(${READ}, 'PlatformError', failedWith('Could not read'));`,
    `const text = Effect.catch(${READ}, (error) => Effect.fail(new ReadFailed({ error })));`,
  ],
});

/**
 * The option naming the functions, imported from another module, whose call returns a handler that fails (#1488).
 */
const FACTORIES = [
  {
    failingHandlerFactories: ['failedWith'],
  },
];

ruleTester.run('house/no-swallowed-file-system-error, imported handler factories', noSwallowedFileSystemError, {
  invalid: [
    {
      code: `import { failedWith } from './failed-with.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      errors: [ERROR],
      name: 'an imported factory the option does not name',
    },
    {
      code: `import { failedWith } from './failed-with.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      errors: [ERROR],
      name: 'an imported factory with an option that names another',
      options: [
        {
          failingHandlerFactories: ['other'],
        },
      ],
    },
    {
      code: `import { recovered } from './recovered.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', recovered('')));`,
      errors: [ERROR],
      name: 'an imported factory the option does not name, with the option set',
      options: FACTORIES,
    },
    {
      code: `const failedWith = (step) => (cause) => Effect.succeed(step); const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      errors: [ERROR],
      name: 'a local factory that recovers is not made failing by the option',
      options: FACTORIES,
    },
    {
      code: `const failedWith = (step) => (cause) => Effect.fail(step); const text = ${READ}.pipe(Effect.catchTag('PlatformError', (cause) => failedWith(cause)));`,
      errors: [ERROR],
      name: 'a local factory of the named name, which no import binds',
      options: FACTORIES,
    },
    {
      code: `import { failedWith } from './failed-with.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith));`,
      errors: [ERROR],
      name: 'the imported factory passed as a handler without being called',
      options: FACTORIES,
    },
  ],
  valid: [
    {
      code: `import { failedWith } from './failed-with.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failedWith('Could not read')));`,
      name: 'an imported factory the option names, in a pipe',
      options: FACTORIES,
    },
    {
      code: `import { failedWith } from './failed-with.ts'; const text = Effect.catchTag(${READ}, 'PlatformError', failedWith('Could not read'));`,
      name: 'an imported factory the option names, data-first',
      options: FACTORIES,
    },
    {
      code: `import { failedWith } from './failed-with.ts'; const text = ${READ}.pipe(Effect.catch(failedWith('Could not read')));`,
      name: 'an imported factory the option names, in an untagged catch',
      options: FACTORIES,
    },
    {
      code: `import { failedWith as failing } from './failed-with.ts'; const text = ${READ}.pipe(Effect.catchTag('PlatformError', failing('Could not read')));`,
      name: 'an imported factory under another local name',
      options: FACTORIES,
    },
    {
      code: `import { failedWith } from './failed-with.ts'; const wrapped = (step) => failedWith(step); const text = ${READ}.pipe(Effect.catchTag('PlatformError', wrapped('Could not read')));`,
      name: 'a local factory that returns a call of the imported one',
      options: FACTORIES,
    },
  ],
});
