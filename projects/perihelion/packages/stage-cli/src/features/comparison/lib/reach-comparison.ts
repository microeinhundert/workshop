import { Console, Effect, Option, Schema } from 'effect';

import { REACH_COMMANDS, REACHES_START, ReachReport, requireReachReport } from '#src/features/comparison/model/reach-findings.ts';
import { runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { cleanGame } from '#src/features/engine-runs/api/game-run.ts';
import { commandedRun } from '#src/features/engine-runs/model/engine-runs.ts';
import type { ConsoleSetting } from '#src/features/placement/model/console-setting.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * The window the game compares in: a small one, since the rays are the same at any size.
 */
const WINDOW: Resolution = {
  height: 720,
  width: 1280,
};

/**
 * The confetti left out, whose shot at 45 s falls before the last two moments compared: a run held after it with the
 * confetti on has hung the graphics card (#2831). No ray compared meets a piece, so the findings are the same without.
 */
const WITHOUT_CONFETTI: ConsoleSetting = {
  name: 'Perihelion.Confetti.Show',
  value: '0',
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
      seconds: Option.some(REACHES_START),
      settings: [WITHOUT_CONFETTI],
      viewName: Option.none(),
    },
    resolution: WINDOW,
    title: 'The comparison',
  });

  const log = yield* runUnattended(run, cleanGame);
  const report = yield* Effect.fromResult(requireReachReport(log));
  const text = yield* encodeReport(report);

  yield* Console.log(text);
});
