import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

/**
 * The report for a file system failure thrown away in a finalizer, which may not fail.
 */
const FINALIZER_ERROR = {
  messageId: 'swallowedInFinalizer',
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
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.catch(() => { return Effect.succeed(""); }));',
      errors: [ERROR],
      name: 'an untagged catch whose block returns a success',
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
      code: 'const found = fileSystem.stat(file).pipe(Effect.tap(log), Effect.as(1), Effect.catch(fallback));',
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
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.ignore);',
      errors: [ERROR],
      name: 'ignore as a step',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.map(parse), Effect.ignoreCause({ log: true }));',
      errors: [ERROR],
      name: 'ignoreCause called, after a map',
    },
    {
      code: 'const text = Effect.ignore(fileSystem.readFileString(file));',
      errors: [ERROR],
      name: 'ignore data-first',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: () => "", onSuccess: parse }));',
      errors: [ERROR],
      name: 'match whose onFailure ignores the error',
    },
    {
      code: 'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: Function.constNull, onSuccess: parse }));',
      errors: [ERROR],
      name: 'match whose onFailure is a constant function',
    },
    {
      code: 'const text = Effect.matchEffect(fileSystem.readFileString(file), { onFailure: () => Effect.succeed(""), onSuccess: parse });',
      errors: [ERROR],
      name: 'matchEffect data-first whose onFailure ignores the error',
    },
    {
      code: "const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ PlatformError: () => Effect.succeed('') }));",
      errors: [ERROR],
      name: 'catchTags with a PlatformError key',
    },
    {
      code: "const text = Effect.catchTags(fileSystem.readFileString(file), { Other: fallback, PlatformError: () => Effect.succeed('') });",
      errors: [ERROR],
      name: 'catchTags data-first with a PlatformError key among others',
    },
    {
      code: 'const run = Effect.gen(function* () { yield* fileSystem.remove(file).pipe(Effect.exit); });',
      errors: [ERROR],
      name: 'exit whose value is discarded',
    },
    {
      code: 'const run = Effect.gen(function* () { yield* Effect.result(fileSystem.remove(file)); });',
      errors: [ERROR],
      name: 'result data-first whose value is discarded',
    },
    {
      code: 'const done = fileSystem.remove(file).pipe(Effect.exit, Effect.asVoid);',
      errors: [ERROR],
      name: 'exit mapped to void',
    },
    {
      code: 'const done = fileSystem.remove(file).pipe(Effect.result, Effect.map(() => true));',
      errors: [ERROR],
      name: 'result mapped to a constant',
    },
    {
      code: 'const done = Effect.acquireRelease(acquire, () => fileSystem.remove(folder).pipe(Effect.exit));',
      errors: [FINALIZER_ERROR],
      name: 'exit returned from the release of acquireRelease',
    },
    {
      code: 'const done = Effect.acquireRelease(acquire, () => fileSystem.remove(folder).pipe(Effect.exit), { interruptible: true });',
      errors: [FINALIZER_ERROR],
      name: 'exit returned from the release of acquireRelease followed by its options',
    },
    {
      code: 'const done = Effect.acquireRelease(acquire, () => { return Effect.result(fileSystem.remove(folder)); });',
      errors: [FINALIZER_ERROR],
      name: 'result data-first returned from a block release',
    },
    {
      code: 'const done = Effect.addFinalizer(() => fileSystem.remove(folder).pipe(Effect.exit));',
      errors: [FINALIZER_ERROR],
      name: 'exit returned from addFinalizer',
    },
    {
      code: 'const done = work.pipe(Effect.ensuring(fileSystem.remove(folder).pipe(Effect.result)));',
      errors: [FINALIZER_ERROR],
      name: 'result as the finalizer of a piped ensuring',
    },
    {
      code: 'const done = Effect.ensuring(work, fileSystem.remove(folder).pipe(Effect.exit));',
      errors: [FINALIZER_ERROR],
      name: 'exit as the finalizer of a data-first ensuring',
    },
    {
      code: 'const done = work.pipe(Effect.onExit(() => fileSystem.remove(folder).pipe(Effect.exit)));',
      errors: [FINALIZER_ERROR],
      name: 'exit returned from the finalizer of onExit',
    },
  ],
  valid: [
    'const done = Effect.acquireRelease(acquire, () => fileSystem.remove(folder).pipe(Effect.exit, Effect.flatMap(log)));',
    'const done = Effect.acquireRelease(acquire, () => Effect.gen(function* () { const exit = yield* fileSystem.remove(folder).pipe(Effect.exit); yield* log(exit); }));',
    'const done = Effect.acquireRelease(fileSystem.remove(folder).pipe(Effect.exit), release);',
    'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: (error) => describe(error), onSuccess: parse }));',
    'const text = fileSystem.readFileString(file).pipe(Effect.match({ onFailure: toFailure, onSuccess: parse }));',
    'const text = fileSystem.readFileString(file).pipe(Effect.matchEffect({ onFailure: (error) => Effect.fail(toFailure(error)), onSuccess: parse }));',
    'const text = fileSystem.readFileString(file).pipe(Effect.matchEffect({ onFailure: () => Effect.fail(new Missing()), onSuccess: parse }));',
    "const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ Other: () => Effect.succeed('') }));",
    'const text = fileSystem.readFileString(file).pipe(Effect.catchTags({ PlatformError: (error) => Effect.fail(toFailure(error)) }));',
    'const outcome = fileSystem.readFileString(file).pipe(Effect.exit);',
    'const run = Effect.gen(function* () { const exit = yield* fileSystem.remove(file).pipe(Effect.exit); return Exit.isSuccess(exit); });',
    'const outcome = fileSystem.readFileString(file).pipe(Effect.result, Effect.map(inspect));',
    'const run = Effect.gen(function* () { yield* load().pipe(Effect.exit); });',
    'const run = Effect.gen(function* () { yield* fileSystem.exists(file).pipe(Effect.ignore); });',
    'const text = fileSystem.readFileString(file).pipe(Effect.mapError(toFailure), Effect.ignore);',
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
