import { Array, Deferred, Duration, Effect, FileSystem, Function, MutableHashSet, Ref } from 'effect';

import { type PermitLine, withPermit } from '#src/features/engine-line/api/permit-line.ts';
import { EngineLineBusy } from '#src/features/engine-line/model/engine-line-failures.ts';

/**
 * A line of one permit in a folder, checked every second and waited on for ten
 * seconds at most, whose requests leave no work running once their process is gone.
 */
export const lineIn = (folder: string): PermitLine => {
  return {
    checkInterval: Duration.seconds(1),
    folder,
    isWorkLeft: Function.constant(Effect.succeed(false)),
    maximumWait: Duration.seconds(10),
    permits: 1,
    warnedReasons: MutableHashSet.empty(),
  };
};

/**
 * The busy failure of a test's request: the holders ahead, as its message.
 */
export const busyWith = (ahead: readonly string[]) => {
  return EngineLineBusy.make({
    message: Array.join(ahead, ', '),
  });
};

/**
 * A request of a holder whose wait is not told and whose busy failure names the holders ahead.
 */
export const requestOf = (holder: string) => {
  return {
    busy: busyWith,
    holder,
    onQueued: Function.constant(Effect.void),
  };
};

/**
 * The work of a holder that records its start in `started` and then holds the
 * permit until released: the work, what ends once it started, and what releases it.
 */
export const heldWork = Effect.fnUntraced(function* (holder: string, started: Ref.Ref<readonly string[]>) {
  const begun = yield* Deferred.make<void>();
  const release = yield* Deferred.make<void>();

  return {
    begun: Deferred.await(begun),
    release: Deferred.succeed(release, undefined),
    work: Effect.gen(function* () {
      yield* Ref.update(started, Array.append(holder));
      yield* Deferred.succeed(begun, undefined);
      yield* Deferred.await(release);
    }),
  };
});

/**
 * A request of a holder that has taken the line's permit, and holds it until released.
 */
export const holding = Effect.fnUntraced(function* (line: PermitLine, holder: string, started: Ref.Ref<readonly string[]>) {
  const { begun, release, work } = yield* heldWork(holder, started);
  const fiber = yield* Effect.forkChild(withPermit(line, requestOf(holder))(work));

  yield* begun;

  return {
    fiber,
    release,
  };
});

/**
 * The names of the files in a folder.
 */
export const filesIn = (folder: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.readDirectory(folder);
  });
};

/**
 * Runs a request on the line in a folder on which another process
 * left a request: what it answered, and the files left after it.
 */
export const runAlone = Effect.fnUntraced(function* (folder: string) {
  const ran = yield* withPermit(lineIn(folder), requestOf('next'))(Effect.succeed('ran'));
  const left = yield* filesIn(folder);

  return {
    left,
    ran,
  };
});
