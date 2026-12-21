import { Array, Clock, Console, Duration, Effect, Option, Ref, String } from 'effect';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { type PermitLine, withPermit } from '#src/shared/api/permit-line.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { EngineLineBusy } from '#src/shared/model/engine-line-failures.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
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
 * The engine line of the stage's host: one engine run at a time, since two would fight for the GPU, the memory and the
 * fixed ports.
 */
const engineLine = (folder: string): PermitLine => {
  return {
    checkInterval: CHECK_INTERVAL,
    folder,
    maximumWait: MAXIMUM_WAIT,
    permits: 1,
  };
};

/**
 * The engine runs ahead, in words, with the verb that goes with them: `is the game in <folder>`, `are … and …`.
 */
const aheadInWords = (ahead: readonly string[]) => {
  if (!Array.isReadonlyArrayNonEmpty(ahead)) {
    return 'is an engine run that has just ended';
  }

  if (Array.isReadonlyArrayNonEmpty(Array.drop(ahead, 1))) {
    return `are ${spokenList(ahead)}`;
  }

  return `is ${spokenList(ahead)}`;
};

/**
 * Tells how long the run waited, in whole seconds rounded up, where it waited.
 */
const printWaited = Effect.fnUntraced(function* (run: EngineRun, queuedAt: Ref.Ref<Option.Option<number>>) {
  const since = yield* Ref.get(queuedAt);
  const now = yield* Clock.currentTimeMillis;

  if (Option.isSome(since)) {
    yield* Console.error(`${run.title} took its turn after ${Duration.format(Duration.seconds(Math.ceil((now - since.value) / 1000)))}.`);
  }
});

/**
 * Runs an engine program as `runEngine` does once it is its turn on the host's engine line, in order of arrival among
 * the engine runs of every checkout of the host, and tells on standard error, where it has to wait, who is ahead of it
 * and how long it waited. Fails with `EngineLineBusy`, naming the runs ahead, where its turn does not come within three
 * hours, and with `EngineLineUnusable`, naming the line's folder, where the line cannot be read or written.
 */
export const runEngineInTurn = Effect.fn('runEngineInTurn')(function* (run: EngineRun) {
  const stageProject = yield* StageProject;
  const queuedAt = yield* Ref.make(Option.none<number>());
  const runner = String.uncapitalize(run.title);

  return yield* withPermit(engineLine(stageProject.engineLine), {
    busy: (ahead) => {
      return EngineLineBusy.make({
        message: `After ${Duration.format(MAXIMUM_WAIT)} on the engine line in ${stageProject.engineLine}, ${runner} stopped waiting: ahead of it ${aheadInWords(ahead)}. Run it again once they have ended.`,
      });
    },
    holder: `${runner} in ${stageProject.root}`,
    onQueued: (ahead) => {
      return Effect.andThen(
        Effect.flatMap(Clock.currentTimeMillis, (now) => {
          return Ref.set(queuedAt, Option.some(now));
        }),
        Console.error(`Waiting for the engine line, which lets one engine run of the host go at a time: ahead of ${runner} ${aheadInWords(ahead)}.`),
      );
    },
  })(Effect.andThen(printWaited(run, queuedAt), runEngine(run)));
});
