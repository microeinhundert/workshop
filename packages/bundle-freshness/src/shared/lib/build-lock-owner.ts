import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Context, Effect, FileSystem, Function, Option, Path, type PlatformError, Predicate, Schema } from 'effect';

import { PidSchema } from '#src/shared/lib/process-liveness.ts';
import type { PackFailed } from '#src/shared/model/pack-failures.ts';

/**
 * The folder, beside `dist/`, whose existence says that a run is building. It is created atomically: its owner record
 * is written into a folder of its own, which is renamed to this name, and a rename onto a folder with files in it
 * fails, so the lock is never seen without its record and never replaces another.
 */
export const LOCK_FOLDER = 'dist.lock';

/**
 * The folder, beside the lock, that a run holds while it removes or rewrites the lock: one run at a time looks at the
 * lock to judge it and moves it, so the lock it judged is the lock it moves.
 */
export const GUARD_FOLDER = 'dist.lock.takeover';

/**
 * The file in the lock folder that names the run holding it.
 */
export const OWNER_FILE = 'owner.json';

/**
 * The variable a build that a locked run starts inherits: the token of the run holding the lock, so that the build
 * (the build of the package) does not wait on a lock its own parent holds.
 */
export const LOCK_TOKEN_VARIABLE = 'BUNDLE_FRESHNESS_BUILD_LOCK_TOKEN';

/**
 * Who holds a lock: the process id of the process that builds (so a lock of a killed run is known at once), the host
 * that process runs on (so a process id is judged only where it means something) and a token that is the run's alone
 * (so a lock of another run is never taken for one's own, whatever the process ids).
 */
export const Owner = Schema.Struct({
  host: Schema.String,
  pid: PidSchema,
  token: Schema.String,
});

/**
 * The token of the lock the running build is under, for the build it starts
 * to inherit ({@link LOCK_TOKEN_VARIABLE}); none outside `ensureBuilt`.
 */
export const HeldLockToken = Context.Reference<Option.Option<string>>('@microeinhundert/bundle-freshness/build-lock-owner/HeldLockToken', {
  defaultValue: Option.none,
});

/**
 * Checks that the lock the running build holds is still its own, failing where it is not: the build runs it just before
 * it swaps `dist/`, so that a build whose lock was lost swaps nothing. It succeeds where no lock is held.
 */
export const HeldLockCheck = Context.Reference<Effect.Effect<void, PackFailed | PlatformError.PlatformError>>('@microeinhundert/bundle-freshness/build-lock-owner/HeldLockCheck', {
  defaultValue: Function.constant(Effect.void),
});

/**
 * Reads an owner record from its text.
 */
const decodeOwner = Schema.decodeEffect(Schema.fromJsonString(Owner));

/**
 * Writes an owner record as text.
 */
export const encodeOwner = Schema.encodeEffect(Schema.fromJsonString(Owner));

/**
 * Whether the failure of a rename or a create is that the lock is there already: the reason
 * of a rename onto a folder with files in it, or of a create where the name is taken.
 */
export const isTaken = (error: PlatformError.PlatformError) => {
  return Predicate.isTagged(error.reason, 'AlreadyExists') || Predicate.isTagged(error.reason, 'DirectoryNotEmpty');
};

/**
 * Writes the owner record into the folder.
 */
export const writeOwner = Effect.fn('writeOwner')(function* (folder: string, owner: typeof Owner.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeOwner(owner));

  yield* fileSystem.writeFileString(path.join(folder, OWNER_FILE), text);
});

/**
 * Replaces the owner record of a lock by another, atomically: the new record is written
 * beside the old and renamed over it, so a reader sees one or the other, whole.
 */
export const rewriteOwner = Effect.fn('rewriteOwner')(function* (lock: string, owner: typeof Owner.Type) {
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeOwner(owner));

  yield* writeFileAtomic(path.join(lock, OWNER_FILE), text);
});

/**
 * Who holds the lock; none where the folder is gone or holds no record
 * that can be read. Any other failure to read the record fails.
 */
export const readOwner = Effect.fn('readOwner')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  if (Option.isNone(text)) {
    return Option.none();
  }

  return yield* Effect.option(decodeOwner(text.value));
});
