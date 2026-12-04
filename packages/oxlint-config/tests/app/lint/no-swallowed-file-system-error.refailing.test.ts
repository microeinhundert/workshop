import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

// A handler that fails again on every path recovers nothing, so it swallows no file system failure (#1171).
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
