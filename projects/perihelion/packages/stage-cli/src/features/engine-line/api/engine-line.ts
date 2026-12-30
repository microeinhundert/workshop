import { Array, Clock, Console, Duration, Effect, MutableHashSet, Option, Ref, Semaphore, String } from 'effect';

import { isEngineLeftBy } from '#src/features/engine-line/api/left-engine.ts';
import { CurrentTurn, type PermitLine, withinTurn, withPermit } from '#src/features/engine-line/api/permit-line.ts';
import { EngineLineBusy } from '#src/features/engine-line/model/engine-line-failures.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { spokenDuration } from '#src/shared/model/spoken-duration.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * How often an engine run that waits checks its place on the line.
 */
const CHECK_INTERVAL = Duration.seconds(2);

/**
 * How long an engine run waits for its turn at most: about as long as an unattended run may take
 * (`-ExitTimeout=3600`) for the two or three runs that are usually ahead of it.
 */
const MAXIMUM_WAIT = Duration.hours(3);

/**
 * The engine line of the stage's host: one engine run at a time,
 * since two would fight for the GPU, the memory and the fixed ports.
 */
const engineLine = (folder: string): PermitLine => {
  return {
    checkInterval: CHECK_INTERVAL,
    folder,
    isWorkLeft: isEngineLeftBy,
    maximumWait: MAXIMUM_WAIT,
    permits: 1,
    warnedReasons: MutableHashSet.empty(),
  };
};

/**
 * The engine runs ahead, in words, with the verb that goes with them: `is the game in <folder>`, `are … and …`.
 */
const aheadInWords = (ahead: readonly string[]) => {
  if (!Array.isReadonlyArrayNonEmpty(ahead)) {
    return 'is a run it could not name';
  }

  if (Array.isReadonlyArrayNonEmpty(Array.drop(ahead, 1))) {
    return `are ${spokenList(ahead)}`;
  }

  return `is ${spokenList(ahead)}`;
};

/**
 * The failure of a runner whose turn did not come within the maximum wait, with what to do: run it again once the runs
 * ahead have ended, or, where no look at the line ended, see to what hangs.
 */
const busyLine = (folder: string, runner: string) => {
  return (ahead: readonly string[]) => {
    const waited = Duration.format(MAXIMUM_WAIT);

    if (!Array.isReadonlyArrayNonEmpty(ahead)) {
      return EngineLineBusy.make({
        message: `After ${waited} the first look of ${runner} at the engine line in ${folder} had not ended: the folder or the system’s process list (ps) hangs. Run it again once both answer.`,
      });
    }

    return EngineLineBusy.make({
      message: `After ${waited} on the engine line in ${folder}, ${runner} stopped waiting: ahead of it ${aheadInWords(ahead)}. Run it again once they have ended.`,
    });
  };
};

/**
 * Tells how long the title's runs waited, in whole seconds rounded up, where they waited.
 */
const printWaited = Effect.fnUntraced(function* (title: string, queuedAt: Ref.Ref<Option.Option<bigint>>) {
  const since = yield* Ref.get(queuedAt);
  const now = yield* Clock.monotonicTimeNanos;

  if (Option.isSome(since)) {
    yield* Console.error(`${title} took its turn after ${spokenDuration(Duration.nanos(now - since.value))}.`);
  }
});

/**
 * Does the work of an engine run, titled as the runs behind it read it, once it is its turn on the host's engine
 * line, in order of arrival among the engine runs of every checkout of the host, and tells on standard error, where
 * it has to wait, who is ahead of it and how long it waited. The work holds everything that reads or writes a file
 * another run of the checkout writes too (a report, a capture's files, `Content/`), before the engine starts and
 * after it ended, so that no other run comes between. Called in work that has its turn already, does its own in
 * that turn, as for runs that belong together, and there too one at a time, a wait it neither tells nor limits
 * ({@link withinTurn}). Fails with `EngineLineBusy`, naming the runs ahead, where its turn does not come within
 * three hours, and with `EngineLineUnusable`, naming the line's folder, where the line cannot be read or written.
 */
export const inEngineTurn = Effect.fn('inEngineTurn')(function* <Value, Failure, Requirements>(title: string, work: Effect.Effect<Value, Failure, Requirements>) {
  const currentTurn = yield* CurrentTurn;

  if (Option.isSome(currentTurn)) {
    return yield* withinTurn(currentTurn.value, work);
  }

  const stageProject = yield* StageProject;
  const queuedAt = yield* Ref.make(Option.none<bigint>());
  const runner = String.uncapitalize(title);

  return yield* withPermit(engineLine(stageProject.engineLine), {
    busy: busyLine(stageProject.engineLine, runner),
    holder: `${runner} in ${stageProject.root}`,
    onQueued: (ahead) => {
      return Effect.andThen(
        Effect.flatMap(Clock.monotonicTimeNanos, (now) => {
          return Ref.set(queuedAt, Option.some(now));
        }),
        Console.error(`Waiting for the engine line, which lets one engine run of the host go at a time: ahead of ${runner} ${aheadInWords(ahead)}.`),
      );
    },
  })(Effect.andThen(printWaited(title, queuedAt), work));
});

/**
 * Lets a run go beside the others of the turn it is called in, where they would otherwise go one at a time. For runs
 * that share out one job, write no file of each other's and draw nothing; outside a turn it changes nothing.
 */
export const besideOthers = Effect.fnUntraced(function* <Value, Failure, Requirements>(run: Effect.Effect<Value, Failure, Requirements>) {
  const currentTurn = yield* CurrentTurn;

  if (Option.isNone(currentTurn)) {
    return yield* run;
  }

  const ownTurn = {
    ...currentTurn.value,
    parts: yield* Semaphore.make(1),
  };

  return yield* Effect.provideService(run, CurrentTurn, Option.some(ownTurn));
});
