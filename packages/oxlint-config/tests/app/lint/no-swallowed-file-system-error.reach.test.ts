import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedFileSystemError',
};

// A file system call behind a function of the module is followed (#1499).
ruleTester.run('house/no-swallowed-file-system-error, calls behind a helper of the module', noSwallowedFileSystemError, {
  invalid: [
    {
      code: 'const readLock = (root) => fileSystem.readFileString(root); const look = (root) => readLock(root).pipe(Effect.orElseSucceed(Function.constFalse));',
      errors: [ERROR],
      name: 'an arrow helper that reads a file',
    },
    {
      code: 'function readLock(root) { return fileSystem.readFileString(root); } const look = (root) => Effect.ignore(readLock(root));',
      errors: [ERROR],
      name: 'a function declaration called data-first',
    },
    {
      code: "const readLock = Effect.fnUntraced(function* (root) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(root); }); const look = (root) => readLock(root).pipe(Effect.catchTags({ PlatformError: () => Effect.succeed('') }));",
      errors: [ERROR],
      name: 'an Effect.fnUntraced helper whose catchTags recovers the PlatformError',
    },
    {
      code: "const holder = Effect.fnUntraced(function* (root) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(root).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''))); }); const read = Effect.fnUntraced(function* (root) { return yield* holder(root); }); const look = (root) => read(root).pipe(Effect.catchTags({ PlatformError: () => Effect.succeed('') }));",
      errors: [ERROR],
      name: 'a helper two calls away, whose own NotFound recovery lets the other reasons through',
    },
    {
      code: 'const readLock = (root) => fileSystem.readFileString(root); const look = Effect.fn(function* (root) { return yield* readLock(root); }, Effect.ignore);',
      errors: [
        {
          messageId: 'swallowedByEffectFn',
        },
      ],
      name: 'a step after an Effect.fn body that calls a helper that reads',
    },
  ],
  valid: [
    'const readLock = (root) => fileSystem.readFileString(root); const look = (root) => readLock(root).pipe(Effect.mapError(toTyped));',
    "const readLock = (root) => fileSystem.readFileString(root); const look = (root) => readLock(root).pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed('')));",
    'const parse = (root) => Effect.succeed(root); const look = (root) => parse(root).pipe(Effect.orElseSucceed(Function.constFalse));',
    'const check = (root) => fileSystem.exists(root); const look = (root) => check(root).pipe(Effect.orElseSucceed(Function.constFalse));',
    'const loop = (root) => loop(root); const look = (root) => loop(root).pipe(Effect.ignore);',
    'const first = (root) => second(root); const second = (root) => first(root); const look = (root) => first(root).pipe(Effect.ignore);',
    'const deferred = (root) => () => fileSystem.readFileString(root); const look = (root) => deferred(root).pipe(Effect.ignore);',
    'const look = (root) => imported(root).pipe(Effect.ignore);',
    'const a = (root) => fileSystem.readFileString(root); const b = (root) => a(root); const c = (root) => b(root); const d = (root) => c(root); const e = (root) => d(root); const look = (root) => e(root).pipe(Effect.ignore);',
  ],
});

// A file system call sequenced into a pipe of another effect is judged against the swallows after it (#1509).
ruleTester.run('house/no-swallowed-file-system-error, calls sequenced into a pipe', noSwallowedFileSystemError, {
  invalid: [
    {
      code: 'const run = (path) => other.pipe(Effect.andThen(fileSystem.remove(path)), Effect.ignore);',
      errors: [ERROR],
      name: 'andThen of a call, then ignore',
    },
    {
      code: 'const run = (path) => other.pipe(Effect.flatMap(() => fileSystem.remove(path)), Effect.orElseSucceed(Function.constFalse));',
      errors: [ERROR],
      name: 'flatMap of a function that returns a call, then orElseSucceed',
    },
    {
      code: 'const run = (path) => other.pipe(Effect.zip(fileSystem.remove(path)), Effect.ignore);',
      errors: [ERROR],
      name: 'zip of a call, then ignore',
    },
    {
      code: 'const run = (path) => other.pipe(Effect.zip(fileSystem.remove(path), { concurrent: true }), Effect.option);',
      errors: [ERROR],
      name: 'zip of a call with the concurrent option, then option',
    },
    {
      code: 'const run = (path) => other.pipe(Effect.zipWith(fileSystem.remove(path), (left, right) => right), Effect.ignore);',
      errors: [ERROR],
      name: 'zipWith of a call, then ignore',
    },
    {
      code: 'const run = (path) => Effect.ignore(Effect.zip(other, fileSystem.remove(path)));',
      errors: [ERROR],
      name: 'zip data-first inside ignore',
    },
    {
      code: 'const run = (path) => pipe(other, Effect.tap(() => fileSystem.remove(path)), Effect.map(Function.constVoid), Effect.ignore);',
      errors: [ERROR],
      name: 'the function form of pipe, with a failure-keeping step between',
    },
    {
      code: 'const run = (path) => Effect.ignore(Effect.andThen(other, fileSystem.remove(path)));',
      errors: [ERROR],
      name: 'andThen data-first inside ignore',
    },
    {
      code: "const run = (path) => other.pipe(Effect.andThen(fileSystem.remove(path)), Effect.catchTag('PlatformError', () => Effect.void));",
      errors: [ERROR],
      name: 'andThen of a call, then a catchTag that recovers the PlatformError',
    },
    {
      code: 'const run = (path) => Effect.ignore(Effect.zipWith(other, fileSystem.remove(path), (left, right) => right));',
      errors: [ERROR],
      name: 'zipWith data-first with the call at argument 1',
    },
    {
      code: 'const removeLock = () => fileSystem.remove(lock); const run = (path) => other.pipe(Effect.andThen(removeLock), Effect.ignore);',
      errors: [ERROR],
      name: 'andThen of a function of the module that removes, passed by reference',
    },
    {
      code: 'const removal = fileSystem.remove(lock); const run = (path) => other.pipe(Effect.andThen(removal), Effect.ignore);',
      errors: [ERROR],
      name: 'andThen of an effect held by a const, passed by reference',
    },
    {
      code: 'const removal = fileSystem.remove(lock); const run = Effect.fnUntraced(function* () { yield* removal; }, Effect.ignore);',
      errors: [
        {
          messageId: 'swallowedByEffectFn',
        },
      ],
      name: 'a step after an Effect.fn body that yields an effect held by a const',
    },
  ],
  valid: [
    'const parsed = parse(path); const run = (path) => other.pipe(Effect.andThen(parsed), Effect.ignore);',
    'const run = (path) => other.pipe(Effect.andThen(imported), Effect.ignore);',
    'const loop = loop; const run = (path) => other.pipe(Effect.andThen(loop), Effect.ignore);',
    'const run = (path) => other.pipe(Effect.andThen(fileSystem.remove(path)), Effect.mapError(toTyped));',
    "const run = (path) => other.pipe(Effect.andThen(fileSystem.remove(path)), Effect.catchReason('PlatformError', 'NotFound', () => Effect.void));",
    'const run = (path) => other.pipe(Effect.andThen(parse(path)), Effect.ignore);',
    'const run = (path) => other.pipe(Effect.zip(parse(path)), Effect.ignore);',
    'const run = (path) => other.pipe(Effect.zipWith(parse(path), (left, right) => right), Effect.ignore);',
    'const run = (path) => other.pipe(Effect.zipWith(parse(path), (left, right) => fileSystem.remove(path)), Effect.ignore);',
    'const run = (path) => Effect.ignore(Effect.zipWith(other, parse(path), (left, right) => fileSystem.remove(path)));',
    'const run = (path) => other.pipe(Effect.zip(fileSystem.remove(path)), Effect.mapError(toTyped));',
    'const run = (path) => other.pipe(Effect.andThen(fileSystem.remove(path)), Effect.tapError((error) => Effect.logWarning(error)), Effect.ignore);',
    'const run = (path) => other.pipe(Effect.ignore, Effect.andThen(fileSystem.remove(path)));',
    'const run = (path) => other.pipe(Effect.andThen(fileSystem.exists(path)), Effect.orElseSucceed(Function.constFalse));',
    'const run = (path) => other.pipe(Effect.andThen(() => deferred(() => fileSystem.remove(path))), Effect.ignore);',
  ],
});

// A helper that recovers the whole PlatformError leaves nothing for its caller's swallow to drop.
ruleTester.run('house/no-swallowed-file-system-error, helpers that recover the whole failure', noSwallowedFileSystemError, {
  invalid: [
    {
      code: "const readLock = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''))); const look = (root) => readLock(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper that recovers one reason after a logging tap',
    },
    {
      code: 'const readLock = (root) => fileSystem.readFileString(root).pipe(Effect.mapError(toTyped)); const look = (root) => readLock(root).pipe(Effect.ignore);',
      errors: [ERROR],
      name: 'a helper that only maps the failure',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchReason('PlatformError', 'Unknown', () => Effect.succeed(''))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchReason of Unknown has no fallback, so the other reasons escape',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchReasons('PlatformError', { Unknown: () => Effect.succeed('') })); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchReasons of Unknown has no fallback',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => { if (error.reason._tag === 'NotFound') { return Effect.succeed(''); } return Effect.fail(error); })); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler fails again on some paths',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.orElseSucceed(() => ''), Effect.andThen(fileSystem.remove(root))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper that sequences a file system call after the swallow',
    },
    {
      code: "const lockLook = Effect.fnUntraced(function* (root) { const files = yield* FileSystem.FileSystem; yield* files.remove(root); return yield* files.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.orElseSucceed(() => '')); }); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper with a file system call outside its returns',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => isMissing(error) ? Effect.succeed('') : Effect.fail(error))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler fails on one branch of a ternary',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => isMissing(error) && Effect.fail(error))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler is a logical expression with a failure',
    },
    {
      code: "const toLockError = (error) => Effect.fail(new LockError({ error })); const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', toLockError)); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler is a named function that fails',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', toLockError)); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler is an imported name',
    },
    {
      code: 'const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catch(Effect.fail)); const look = (root) => lockLook(root).pipe(Effect.ignore);',
      errors: [ERROR],
      name: 'a helper whose catch handler is Effect.fail itself',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => Effect.gen(function* () { return yield* Effect.fail(error); }))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler is an Effect.gen that fails',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', Effect.fnUntraced(function* (error) { return yield* Effect.fail(error); }))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler is an Effect.fnUntraced that fails',
    },
    {
      code: "const failedWith = (step) => (error) => (step === 'x' ? Effect.succeed('') : Effect.fail(error)); const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', failedWith('Could not read'))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTag handler comes from a local factory that fails on some path',
    },
    {
      code: "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTags({ ...handlers }, () => Effect.succeed(''))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose catchTags object spreads handlers and has only a fallback',
    },
    {
      code: "const lockLook = Effect.fnUntraced(function* (root) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.orElseSucceed(() => '')); }, Effect.andThen(fileSystem.remove(lock))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
      errors: [ERROR],
      name: 'a helper whose Effect.fn takes a step after its body that reaches the file system',
    },
  ],
  valid: [
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => Effect.die(error))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', (error) => isMissing(error) ? Effect.succeed('') : Effect.logWarning(error))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const recovered = () => Effect.succeed(''); const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', recovered)); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catch(() => Effect.succeed(''))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    'const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.ignoreCause); const look = (root) => lockLook(root).pipe(Effect.ignore);',
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.match({ onFailure: () => '', onSuccess: Function.identity })); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(''), () => Effect.succeed(''))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchReasons('PlatformError', { NotFound: () => Effect.succeed('') }, () => Effect.succeed(''))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.orElseSucceed(() => 'unknown')); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    'const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.ignore); const look = (root) => lockLook(root).pipe(Effect.option);',
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTag('PlatformError', () => Effect.succeed(''))); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => fileSystem.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.catchTags({ PlatformError: () => Effect.succeed('') })); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = (root) => Effect.orElseSucceed(Effect.tapError(fileSystem.readFileString(root), (error) => Effect.logWarning(error)), () => ''); const look = (root) => lockLook(root).pipe(Effect.ignore);",
    "const lockLook = Effect.fnUntraced(function* (root) { const files = yield* FileSystem.FileSystem; return yield* files.readFileString(root).pipe(Effect.tapError((error) => Effect.logWarning(error)), Effect.orElseSucceed(() => '')); }); const look = (root) => lockLook(root).pipe(Effect.ignore);",
  ],
});
