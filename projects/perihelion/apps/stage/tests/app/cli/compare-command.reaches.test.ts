import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { ReachesUncompared } from '#src/features/comparison/model/comparison-failures.ts';
import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { UNCLEAN_RESULT_TEXT, withBench } from '#tests/helpers/agent-runs.ts';
import { REACH_MOMENTS } from '#tests/helpers/reach-moments.ts';
import { lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The lines of the run's moments with every laser dark, as the engine writes them.
 */
const DARK_LINES = Array.map(REACH_MOMENTS, (moment) => {
  return `[2026.12.22-15.52.13:731][ 78]LogPerihelionStage: Display: The lights' reaches at ${moment}: of 0 rays 0 end where the stage's triangles have it, 0 graze an edge and 0 are apart.`;
});

/**
 * The log of a run that compared its 30 moments, all but the first with every laser dark, as the engine writes its
 * lines.
 */
const COMPARED_LOG = Array.join(
  [
    unindent`
      [2026.12.22-15.52.11:903][ 40]LogConsoleResponse: Display: Perihelion.Alternate: variant 0 (Perihelion.LightReach.Compare Floor 4 ) in round 0.
      [2026.12.22-15.52.12:118][ 46]LogPerihelionStage: Display: The lights' reaches at Floor, 4.00 s: of 18704 rays 18703 end where the stage's triangles have it, 1 graze an edge and 0 are apart.
    `,
    ...Array.drop(DARK_LINES, 1),
  ],
  '\n',
);

/**
 * Reads the JSON the run printed.
 */
const decodeReport = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Compare command', (it) => {
  it.effect('compare reaches holds the show at its moments in one run of the game, from three Views in turn', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(
        ['compare', 'reaches'],
        withBench({
          log: COMPARED_LOG,
        }),
      );

      assertSuccess(result, undefined);
      assert.include(
        lastLine(lines),
        '-game -windowed -ResX=1280 -ResY=720 -PerihelionTime=4 -PerihelionPaused -AgentMode -ExecCmds=Perihelion.Alternate 1.5 1 Perihelion.LightReach.Compare Floor 4 | Perihelion.LightReach.Compare Crane 5.5 | Perihelion.LightReach.Compare Hall 7 | Perihelion.LightReach.Compare Floor 8.5 | ',
      );
      assert.include(lastLine(lines), ' | Perihelion.LightReach.Compare Hall 47.5 -');
    });
  });

  it.effect('compare reaches prints, as JSON, what each moment’s rays did', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['compare', 'reaches'],
        withBench({
          log: COMPARED_LOG,
        }),
      );

      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(globalThis.String(Array.lastNonEmpty(['', ...printed])));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(report, {
        moments: [
          {
            apart: 0,
            grazing: 1,
            moment: 'Floor, 4.00 s',
            rays: 18_704,
            same: 18_703,
          },
          ...Array.map(Array.drop(REACH_MOMENTS, 1), (moment) => {
            return {
              apart: 0,
              grazing: 0,
              moment,
              rays: 0,
              same: 0,
            };
          }),
        ],
        rays: 18_704,
      });
    });
  });

  it.effect('compare reaches fails with ReachesUncompared where the run compared no ray at all, which would pass for agreement', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['compare', 'reaches'],
        withBench({
          log: Array.join(DARK_LINES, '\n'),
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ReachesUncompared.make({
          message: 'The run compared none of the lights\' rays: its log holds 30 comparisons ("The lights\' reaches at …") and no ray in any. No light asks for rays.',
        }),
      );
    });
  });

  it.effect('compare reaches fails with EngineRunUnclean, and prints nothing, where the run logged an error, here the Generator’s', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['compare', 'reaches'],
        withBench({
          log: COMPARED_LOG,
          result: UNCLEAN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      const printed = yield* TestConsole.logLines;

      deepStrictEqual(
        failure,
        EngineRunUnclean.make({
          message: 'The comparison logged 1 error (LogPerihelionGenerate 1), though it ended with 0: LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.',
        }),
      );
      assert.deepStrictEqual(printed, []);
    });
  });
});
