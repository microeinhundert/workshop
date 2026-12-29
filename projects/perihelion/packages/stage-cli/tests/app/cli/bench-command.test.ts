import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Inspectable, Path, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { EngineRunUnclean } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { BenchIncomplete, BenchSettingUnset, ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { UNCLEAN_RESULT_TEXT, withBench } from '#tests/helpers/agent-runs.ts';
import { cutProfileText, frameOf, profileText, switchTo } from '#tests/helpers/gpu-profiles.ts';
import { type EngineWrites, flagRefused, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * What `--variant` asks for where it refuses a variant.
 */
const VARIANT_EXPECTED = 'Expected base, or <name>=<number>[,<name>=<number>…] for console variables of r., sg., fx., t. or Perihelion., such as r.MegaLights.Allowed=0,Perihelion.Air.Haze=0';

/**
 * The profile of two variants in two rounds, the second 10 ms costlier, after the round the game starts in.
 */
const TWO_ROUNDS = profileText([frameOf(300), frameOf(90), frameOf(80, switchTo(1)), frameOf(70), frameOf(20, switchTo(0)), frameOf(20), frameOf(30, switchTo(1)), frameOf(30), frameOf(22, switchTo(0)), frameOf(22), frameOf(32, switchTo(1)), frameOf(32)]);

/**
 * The command line that compares the stage as it is with the stage without haze, in the rounds given.
 */
const benchOfHaze = (rounds: number) => {
  return ['bench', '--name', 'haze', '--variant', 'base', '--variant', 'Perihelion.Air.Haze=0,r.VolumetricFog=1', '--rounds', `${rounds}`, '--seconds', '1.5'];
};

/**
 * The comparison in the two rounds its profile holds.
 */
const HAZE_BENCH = benchOfHaze(2);

/**
 * The log of the comparison's run, in part: the engine writes each variable
 * it set and the value it holds from then on, after the time and the frame.
 */
const HAZE_LOG = unindent`
  [2026.12.22-00.53.30:903][  0]LogConsoleResponse: Display: Perihelion.Alternate: variant 0 (& ) in round 0.
  [2026.12.22-00.53.33:191][ 54]LogCsvProfiler: Display: CSVEvent "Cmd: Perihelion.Air.Haze 0" [Frame 53]
  [2026.12.22-00.53.33:191][ 54]Perihelion.Air.Haze = "0"
  [2026.12.22-00.53.33:191][ 54]LogCsvProfiler: Display: CSVEvent "Cmd: r.VolumetricFog 1" [Frame 53]
  [2026.12.22-00.53.33:191][ 54]r.VolumetricFog = "1"
`;

/**
 * What the comparison's run leaves.
 */
const HAZE_RUN = withBench({
  log: HAZE_LOG,
  profile: TWO_ROUNDS,
});

/**
 * A run of the comparison that leaves no profile, in a project that holds one of an earlier bench of the name.
 */
const afterEarlierBench: EngineWrites = Effect.fnUntraced(function* (effect) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { profiles } = yield* StageProject;

  yield* fileSystem.makeDirectory(profiles, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(profiles, 'haze.csv'), TWO_ROUNDS);

  return yield* withBench({
    log: HAZE_LOG,
  })(effect);
});

/**
 * Reads the JSON `bench` printed.
 */
const decodeReport = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Bench command', (it) => {
  it.effect('bench alternates the variants in one run of the game held at its place, each from the values the run began with, one round more than asked for, under a profile of its own name', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage([...HAZE_BENCH, '--view', 'crane', '--time', '40', '--set', 'r.ScreenPercentage=70'], HAZE_RUN);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-game -windowed -ResX=1920 -ResY=1080 -PerihelionView=Crane -PerihelionTime=40 -PerihelionPaused -ini:Engine:[ConsoleVariables]:r.ScreenPercentage=70 -AgentMode -csvGpuStats -ExecCmds=');
      assert.include(lastLine(lines), '-ExecCmds=csvprofile STARTFILE=haze.csv,csvprofile start,Perihelion.Alternate 1.5 3 & | Perihelion.Air.Haze 0 & r.VolumetricFog 1 -');
    });
  });

  it.effect('bench prints, as JSON, what the frames of each variant took under the settings it ran with, but for the first round, in which the game starts, and where the profile is', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { project, result } = yield* runStage(HAZE_BENCH, HAZE_RUN);
      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(Inspectable.toStringUnknown(Array.lastNonEmpty(['', ...printed])));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(report, {
        frames: 8,
        profile: path.join(project, 'Saved/Profiling/CSV/haze.csv'),
        variants: [
          {
            frameMs: 26,
            frames: 4,
            gpuMs: 21,
            passesMs: {
              MegaLights: 11,
              ShadowDepths: 0,
              Unaccounted: 10,
            },
            rounds: {
              count: 2,
              frameMs: {
                highest: 27,
                lowest: 25,
              },
              gpuMs: {
                highest: 22,
                lowest: 20,
              },
            },
            settings: 'base',
          },
          {
            frameMs: 36,
            frames: 4,
            gpuMs: 31,
            passesMs: {
              MegaLights: 21,
              ShadowDepths: 0,
              Unaccounted: 10,
            },
            rounds: {
              count: 2,
              frameMs: {
                highest: 37,
                lowest: 35,
              },
              gpuMs: {
                highest: 32,
                lowest: 30,
              },
            },
            settings: 'Perihelion.Air.Haze=0,r.VolumetricFog=1',
          },
        ],
      });
    });
  });

  it.effect('bench fails with BenchIncomplete, naming the variant and its rounds, where the profile holds fewer rounds of one than it was to run', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { project, result } = yield* runStage(benchOfHaze(3), HAZE_RUN);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        BenchIncomplete.make({
          message: `${path.join(project, 'Saved/Profiling/CSV/haze.csv')} holds the GPU's passes of 2 of the 3 rounds of variant base and of 2 of the 3 rounds of variant Perihelion.Air.Haze=0,r.VolumetricFog=1: the run ended early, or a round is shorter than its frames. Run it again, with longer --seconds.`,
        }),
      );
    });
  });

  it.effect('bench fails with ProfileUnreadable where the run left no profile, though an earlier one of the name was there, or one the engine did not close', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const none = yield* runStage(HAZE_BENCH, afterEarlierBench);

      const cut = yield* runStage(
        HAZE_BENCH,
        withBench({
          log: HAZE_LOG,
          profile: cutProfileText([frameOf(20)]),
        }),
      );

      const noneFailure = yield* Effect.flip(Effect.fromResult(none.result));
      const cutFailure = yield* Effect.flip(Effect.fromResult(cut.result));

      const noneFile = path.join(none.project, 'Saved/Profiling/CSV/haze.csv');

      deepStrictEqual(
        noneFailure,
        ProfileUnreadable.make({
          message: `${noneFile} could not be read: NotFound: FileSystem.readFile (${noneFile})`,
        }),
      );
      deepStrictEqual(
        cutFailure,
        ProfileUnreadable.make({
          message: `${path.join(cut.project, 'Saved/Profiling/CSV/haze.csv')} ends without the header of all its columns, which the engine writes as it closes a profile: the run ended before that, by a crash or before the frames it was to profile were over, and its last frames are lost. Profile again, and let the run end only once its log says "Capture Ended".`,
        }),
      );
    });
  });

  it.effect('bench fails with BenchSettingUnset, naming each variable that took no value, where the engine’s log does not say it set it, as for a name it does not know', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['bench', '--variant', 'base', '--variant', 'Perihelion.Air.Haze=0,r.MegaLigths=0', '--variant', 'fx.Hase=1', '--rounds', '2'],
        withBench({
          log: HAZE_LOG,
          profile: TWO_ROUNDS,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        BenchSettingUnset.make({
          message: 'The engine set r.MegaLigths and fx.Hase in no variant, so the times would compare the stage with itself: it knows no console variable of that name, or one it only reads. Check the spelling.',
        }),
      );
    });
  });

  it.effect('bench fails with EngineRunUnclean where the run logged an error, and prints no times', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        HAZE_BENCH,
        withBench({
          log: HAZE_LOG,
          profile: TWO_ROUNDS,
          result: UNCLEAN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const printed = yield* TestConsole.logLines;

      deepStrictEqual(
        failure,
        EngineRunUnclean.make({
          message: 'The bench logged 1 error (LogPerihelionGenerate 1), though it ended with 0: LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.',
        }),
      );
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('bench refuses a variant that is neither base nor settings a capture may set, before anything runs', () => {
    return Effect.forEach(
      ['net.MaxPlayersOverride=2', 'r.MegaLights.Allowed', 'base,r.MegaLights.Allowed=0', 'r.MegaLights.Allowed=0, r.VolumetricFog=1', 'r.MegaLights.Allowed=0 & quit', ''],
      (variant) => {
        return Effect.gen(function* () {
          const { lines, result } = yield* runStage(['bench', '--variant', 'base', '--variant', variant]);
          const failure = yield* Effect.flip(Effect.fromResult(result));

          deepStrictEqual(
            failure,
            flagRefused(['stage', 'bench'], {
              expected: VARIANT_EXPECTED,
              option: 'variant',
              value: variant,
            }),
          );
          assert.deepStrictEqual(lines, []);
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });

  it.effect('bench needs two variants at least, since one alone is compared with nothing', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['bench', '--variant', 'base']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'bench'], {
          expected: 'at least 2 values',
          option: 'variant',
          value: '1 occurrences',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });
});
