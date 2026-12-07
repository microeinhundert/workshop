import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Boolean, Effect, FileSystem, Function, Option, Path, pipe, type PlatformError, Record, Result, Schema, String } from 'effect';

/**
 * The lockfile of npm, which names every package an install puts below `node_modules/`.
 */
const LOCKFILE = 'package-lock.json';

/**
 * The folder every locked package's path starts with.
 */
const MODULES_PREFIX = 'node_modules/';

/**
 * How many checks of installed packages run at once.
 */
const CHECKS_AT_ONCE = 32;

/**
 * What the check reads of a lockfile: its packages by path, each with whether the install may leave it out
 * (`optional`, as the packages of another platform are).
 */
const LockfileSchema = Schema.Struct({
  packages: Schema.Record(
    Schema.String,
    Schema.Struct({
      optional: Schema.optionalKey(Schema.Boolean),
    }),
  ),
});

/**
 * Reads the text of a lockfile, none when it is no lockfile of that shape.
 */
const decodeLockfile = Schema.decodeOption(Schema.fromJsonString(LockfileSchema));

/**
 * What a half-installed `node_modules` lacks: the locked packages without their `package.json`, and how many the
 * lockfile asks for.
 */
export interface MissingPackages {
  readonly locked: number;
  readonly missing: readonly string[];
}

/**
 * The paths (`node_modules/<name>`, nested ones included) of the packages the lockfile text asks an install to put
 * below `node_modules/`, the optional ones apart; none when the text is no lockfile of that shape.
 */
const lockedPackages = (text: string) => {
  return pipe(
    decodeLockfile(text),
    Option.map((lockfile) => {
      return Array.filter(Record.toEntries(lockfile.packages), ([path]) => {
        return pipe(path, String.startsWith(MODULES_PREFIX));
      });
    }),
  );
};

/**
 * The text of the lockfile of the checkout at `root`, none when it has none.
 */
const lockfileText = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, LOCKFILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * The paths among `lockedPaths` whose package folder below `root` holds no `package.json`.
 */
const withoutManifest = Effect.fnUntraced(function* (root: string, lockedPaths: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.filter(
    lockedPaths,
    (lockedPath) => {
      return Effect.map(fileSystem.exists(path.join(root, lockedPath, 'package.json')), Boolean.not);
    },
    {
      concurrency: CHECKS_AT_ONCE,
    },
  );
});

/**
 * The locked packages of the checkout installed at `root`, with the packages its `node_modules` lacks.
 */
const lockedAndMissing = Effect.fnUntraced(function* (root: string) {
  const text = yield* lockfileText(root);
  const locked = Option.flatMap(text, lockedPackages);

  if (Option.isNone(locked)) {
    return Option.none<MissingPackages>();
  }

  const required = Array.filterMap(locked.value, ([lockedPath, entry]) => {
    if (entry.optional === true) {
      return Result.failVoid;
    }

    return Result.succeed(lockedPath);
  });

  const missing = yield* withoutManifest(root, required);

  return Option.some<MissingPackages>({
    locked: required.length,
    missing,
  });
});

/**
 * Logs a check that could not read the lockfile or a package folder as a warning, with the failure.
 */
const logNotChecked = (root: string, error: PlatformError.PlatformError) => {
  return Effect.logWarning('missing_packages_check_failed').pipe(
    Effect.annotateLogs({
      problem: causeProblem(error),
      root,
    }),
  );
};

/**
 * The locked packages of the checkout at `root` whose `package.json` its `node_modules` lacks, which is what an install
 * killed half-way leaves (a package without its manifest), with how many packages the lockfile asks for. A package
 * the lockfile marks optional is not asked for, since an install leaves out those of another platform. None when the
 * checkout has no `node_modules` (nothing installed yet is no half install, and the lockfile is then not read), no
 * lockfile, or when the lockfile or a package folder cannot be read, so that a check that cannot finish leaves the
 * other worktree checks their say.
 */
export const missingPackages = Effect.fn('missingPackages')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const installed = yield* fileSystem.exists(path.join(root, 'node_modules'));

  if (!installed) {
    return Option.none<MissingPackages>();
  }

  return yield* lockedAndMissing(root).pipe(
    Effect.tapError((error) => {
      return logNotChecked(root, error);
    }),
    Effect.orElseSucceed(Option.none<MissingPackages>),
  );
});
