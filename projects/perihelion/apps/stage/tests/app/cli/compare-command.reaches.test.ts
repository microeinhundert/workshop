import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { ReachesUncompared } from '#src/features/comparison/model/comparison-failures.ts';
import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { UNCLEAN_RESULT_TEXT, withBench } from '#tests/helpers/agent-runs.ts';
import { lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The line of a moment with every laser dark, as the engine writes it.
 */
const DARK_LINE = "[2026.12.22-15.52.13:731][ 78]LogPerihelionStage: Display: The lights' reaches at Crane, 7.94 s: of 0 rays 0 end where the stage's triangles have it, 0 graze an edge and 0 are apart.";

/**
 * The log of a run that compared its 30 moments, all but the first with every laser dark, as the engine writes its
 * lines.
 */
const COMPARED_LOG = Array.join(
  [
    unindent`
      [2026.12.22-15.52.11:903][ 40]LogConsoleResponse: Display: Perihelion.Alternate: variant 0 (Perihelion.LightReach.Compare Floor ) in round 0.
      [2026.12.22-15.52.12:118][ 46]LogPerihelionStage: Display: The lights' reaches at Floor, 6.42 s: of 18704 rays 18703 end where the stage's triangles have it, 1 graze an edge and 0 are apart.
    `,
    ...Array.replicate(DARK_LINE, 29),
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
  it.effect('compare reaches plays the show in one run of the game and compares it from three Views in turn', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(
        ['compare', 'reaches'],
        withBench({
          log: COMPARED_LOG,
        }),
      );

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-game -windowed -ResX=1280 -ResY=720 -PerihelionTime=4 -AgentMode -ExecCmds=Perihelion.Alternate 1.5 10 Perihelion.LightReach.Compare Floor | Perihelion.LightReach.Compare Crane | Perihelion.LightReach.Compare Hall -');
      assert.notInclude(lastLine(lines), '-PerihelionPaused');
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
            moment: 'Floor, 6.42 s',
            rays: 18_704,
            same: 18_703,
          },
          ...Array.replicate(
            {
              apart: 0,
              grazing: 0,
              moment: 'Crane, 7.94 s',
              rays: 0,
              same: 0,
            },
            29,
          ),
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
          log: Array.join(Array.replicate(DARK_LINE, 30), '\n'),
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
