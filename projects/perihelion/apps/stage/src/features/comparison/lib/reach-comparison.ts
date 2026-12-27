import { Console, Effect, Option, Schema } from 'effect';

import { REACH_COMMANDS, REACHES_START, ReachReport, requireReachReport } from '#src/features/comparison/model/reach-findings.ts';
import { inEngineTurn } from '#src/shared/api/engine-line.ts';
import { runGameCleanly } from '#src/shared/api/game-run.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { commandedRun } from '#src/shared/model/engine-runs.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The window the game compares in: a small one, since the rays are the same at any size.
 */
const WINDOW: Resolution = {
  height: 720,
  width: 1280,
};

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(ReachReport, {
    space: 2,
  }),
);

/**
 * Holds the show at one moment after another in the built game, sets how far the graphics card has each of the lights'
 * rays run beside what the stage's own triangles say, from three Views in turn, and prints what each moment's rays did
 * as JSON: the same moments and the same rays in every run. Fails with `EngineRunUnclean`, naming the rays, where one
 * ends elsewhere with no edge beside it to explain it, which the stage logs as an error, with `ReachesIncomplete` where
 * the log does not hold each moment once, and with `ReachesUncompared` where no ray was compared.
 */
export const compareReaches = Effect.fn('compareReaches')(function* () {
  const { engine, stage } = yield* builtStage;

  const run = commandedRun(engine, stage, {
    commands: REACH_COMMANDS,
    placement: {
      areFlashesSoftened: false,
      camera: Option.none(),
      isPlaying: false,
      opening: Option.none(),
      seconds: Option.some(REACHES_START),
      settings: [],
      viewName: Option.none(),
    },
    resolution: WINDOW,
    title: 'The comparison',
  });

  const log = yield* inEngineTurn(run.title, runGameCleanly(run));
  const report = yield* Effect.fromResult(requireReachReport(log));
  const text = yield* encodeReport(report);

  yield* Console.log(text);
});
