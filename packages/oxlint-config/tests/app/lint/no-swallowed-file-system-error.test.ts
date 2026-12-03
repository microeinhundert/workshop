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
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchTag of PlatformError, which recovers every reason',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.option);',
      errors: [ERROR],
      name: 'Effect.option as a step',
    },
    {
      code: 'const text = pipe(fileSystem.readFileString(file), Effect.option);',
      errors: [ERROR],
      name: 'Effect.option in a pipe()',
    },
    {
      code: 'const found = fileSystem.stat(file).pipe(Effect.map(isDirectory), Effect.orElseSucceed(Function.constFalse));',
      errors: [ERROR],
      name: 'a handler after a map',
    },
    {
      code: 'const found = fileSystem.stat(file).pipe(Effect.tap(log), Effect.as(1), Effect.orElse(fallback));',
      errors: [ERROR],
      name: 'a handler after a tap and an as',
    },
    {
      code: "const text = Effect.catchTag(fileSystem.readFileString(file), 'PlatformError', () => Effect.succeed(''));",
      errors: [ERROR],
      name: 'catchTag of PlatformError data-first',
    },
    {
      code: 'const text = Effect.option(fileSystem.readFileString(file));',
      errors: [ERROR],
      name: 'option data-first',
    },
    {
      code: 'const run = Effect.gen(function* () { const files = yield* FileSystem.FileSystem; return yield* files.realPath(file).pipe(Effect.option); });',
      errors: [ERROR],
      name: 'a binding of the service under any name',
    },
    {
      code: "import { Effect, FileSystem as Fs } from 'effect'; const run = Effect.gen(function* () { const disk = yield* Fs.FileSystem; return yield* Effect.orElseSucceed(disk.readFileString(file), () => ''); });",
      errors: [ERROR],
      name: 'a binding of an aliased import, data-first',
    },
    {
      code: 'const real = FileSystem.FileSystem.use((disk) => disk.realPath(file)).pipe(Effect.option);',
      errors: [ERROR],
      name: 'a read inside FileSystem.FileSystem.use',
    },
    {
      code: 'const real = FileSystem.FileSystem.use((disk) => { return disk.realPath(file); }).pipe(Effect.orElseSucceed(() => file));',
      errors: [ERROR],
      name: 'a read in the block of FileSystem.FileSystem.use',
    },
    {
      code: 'const run = Effect.gen(function* () { const { realPath } = yield* FileSystem.FileSystem; return yield* realPath(file).pipe(Effect.option); });',
      errors: [ERROR],
      name: 'a method destructured from the service',
    },
    {
      code: 'const run = Effect.gen(function* () { const { stat: status } = yield* FileSystem.FileSystem; return yield* status(file).pipe(Effect.option); });',
      errors: [ERROR],
      name: 'a method destructured under another name',
    },
  ],
  valid: [
    'const run = Effect.gen(function* () { const files = yield* FileSystem.FileSystem; return yield* files.realPath(file).pipe(Effect.mapError(toFailure), Effect.option); });',
    'const run = Effect.gen(function* () { const files = yield* Other.Service; return yield* files.realPath(file).pipe(Effect.option); });',
    'const run = Effect.gen(function* () { const files = yield* FileSystem.FileSystem; return yield* files.exists(file).pipe(Effect.orElseSucceed(Function.constFalse)); });',
    'const found = FileSystem.FileSystem.use((disk) => disk.exists(file)).pipe(Effect.orElseSucceed(Function.constFalse));',
    'const run = Effect.gen(function* () { const { exists } = yield* FileSystem.FileSystem; return yield* exists(file).pipe(Effect.orElseSucceed(Function.constFalse)); });',
    'const real = Other.Service.use((disk) => disk.realPath(file)).pipe(Effect.option);',
    "import { Effect } from 'other'; const run = Effect.gen(function* () { const files = yield* FileSystem.FileSystem; return yield* files.realPath(file).pipe(Effect.option); });",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', (error) => { return Effect.fail(toFailure(error)); }));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('PlatformError', (error) => Effect.fail(toFailure(error))));",
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTag('Other', () => Effect.succeed('')));",
    'const text = fileSystem.exists(file).pipe(Effect.option);',
    'const found = fileSystem.exists(file).pipe(Effect.map(not), Effect.orElseSucceed(Function.constFalse));',
    'const found = load().pipe(Effect.map(isDirectory), Effect.orElseSucceed(Function.constFalse));',
    'const text = fileSystem.readFileString(file).pipe(Effect.mapError(toFailure), Effect.option);',
    "const names = fileSystem.readDirectory(folder).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed([])));",
    'const names = fileSystem.readDirectory(folder).pipe(Effect.mapError(toFailure));',
    'const found = fileSystem.exists(file).pipe(Effect.orElseSucceed(Function.constFalse));',
    'const quiet = load().pipe(Effect.orElseSucceed(() => none));',
    'const names = other.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));',
    "import { Effect } from 'other'; const names = fileSystem.readDirectory(folder).pipe(Effect.orElseSucceed(Array.empty<string>));",
  ],
});
