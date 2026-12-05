import { Context, Effect, FileSystem, Option, Path, Random, Schema, String } from 'effect';

import { runnerPid } from '#src/features/gate/api/gate-processes.ts';

import { PackFailed } from './pack-failures.ts';

/**
 * The folder, beside `dist/`, whose existence says that a run is building; creating it fails when it exists, atomically,
 * which makes it a lock between processes.
 */
export const LOCK_FOLDER = 'dist.lock';

/**
 * The file in the lock folder that names the run holding it.
 */
export const OWNER_FILE = 'owner.json';

/**
 * The variable a build that a locked run starts inherits: the token of the run holding the lock, so that the build
 * (`tooling/pack/build.ts`) does not wait on a lock its own parent holds.
 */
export const LOCK_TOKEN_VARIABLE = 'HARNESS_KIT_BUILD_LOCK_TOKEN';

/**
 * Who holds a lock: the process id of the run (so a lock of a killed run is known at once) and a token that is the
 * run's alone (so a lock of another run is never taken for one's own, whatever the process ids).
 */
export const Owner = Schema.Struct({
  pid: Schema.Int,
  token: Schema.String,
});

/**
 * The token of the lock the running build is under, for the build it starts to inherit ({@link LOCK_TOKEN_VARIABLE});
 * none outside `ensureBuilt`.
 */
export const HeldLockToken = Context.Reference<Option.Option<string>>('@microeinhundert/harness-kit/tooling/pack/build-lock-owner/HeldLockToken', {
  defaultValue: Option.none,
});

/**
 * Reads an owner record from its text.
 */
export const decodeOwner = Schema.decodeEffect(Schema.fromJsonString(Owner));

/**
 * Writes an owner record as text.
 */
export const encodeOwner = Schema.encodeEffect(Schema.fromJsonString(Owner));

/**
 * A token no other run has: random digits and letters.
 */
export const newToken = Effect.fn('newToken')(function* () {
  const high = yield* Random.nextInt;
  const low = yield* Random.nextInt;

  return String.concat(Math.abs(high).toString(36), Math.abs(low).toString(36));
});

/**
 * The process id of this run, from the shell that started it.
 */
export const ownPid = Effect.fn('ownPid')(function* () {
  return yield* runnerPid().pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `the build lock could not read this process's id: ${error.message}`,
      });
    }),
  );
});

/**
 * Writes the owner record into the lock folder.
 */
export const writeOwner = Effect.fn('writeOwner')(function* (lock: string, owner: typeof Owner.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeOwner(owner));

  yield* fileSystem.writeFileString(path.join(lock, OWNER_FILE), text);
});

/**
 * Who holds the lock; none where the folder is gone, has no record yet (a run between creating it and writing the
 * record) or holds one that cannot be read. Any other failure to read the record fails.
 */
export const readOwner = Effect.fn('readOwner')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE)).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );

  if (Option.isNone(text)) {
    return Option.none();
  }

  return yield* Effect.option(decodeOwner(text.value));
});
