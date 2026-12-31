import { atLeast, between } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Effect, Path, Schema, Struct } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type PlacementFlags, placementFlags, stagePlacement } from '#src/app/cli/placement-flags.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { CaptureName } from '#src/features/captures/model/capture-name.ts';
import { type RunEnd, runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { cleanGame } from '#src/features/engine-runs/api/game-run.ts';
import { benchRun } from '#src/features/engine-runs/model/engine-runs.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { printBench, readBench } from '#src/features/profile/lib/bench-profile.ts';
import { benchCommands, type BenchRequest, type BenchVariant, BenchVariantText, profileFile } from '#src/features/profile/model/bench-variant.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * The flags of `bench`: those that place the run, and those of what it measures.
 */
interface BenchFlags extends PlacementFlags {
  readonly name: string;
  readonly resolution: Resolution;
  readonly rounds: number;
  readonly seconds: number;
  readonly variant: readonly BenchVariant[];
}

/**
 * The seconds a variant runs in a round: long enough for a few frames,
 * and short enough that the GPU's drift falls on every variant alike.
 */
const VariantSeconds = Schema.Finite.check(between(0.5, 60));

/**
 * The proof of a bench's run: that it is clean, and its report from what it left in its profile and its log.
 */
const provenBench = (file: string, request: BenchRequest) => {
  return Effect.fnUntraced(function* (end: RunEnd) {
    const log = yield* cleanGame(end);

    return yield* readBench(file, request, log);
  });
};

/**
 * Compares variants of the stage's settings in one run of the built game, which
 * alternates them round after round, and prints what the frames of each took.
 */
const bench = Effect.fn('bench')(function* (flags: BenchFlags) {
  const path = yield* Path.Path;
  const placement = yield* stagePlacement(flags);
  const { engine, stage } = yield* builtStage;

  const request = {
    ...Struct.pick(flags, ['name', 'rounds', 'seconds']),
    variants: flags.variant,
  };

  const profile = path.join(stage.profiles, profileFile(flags.name));

  const run = benchRun(engine, stage, {
    commands: benchCommands(request),
    placement,
    profile,
    resolution: flags.resolution,
  });

  const report = yield* runUnattended(run, provenBench(profile, request));

  yield* printBench(report);
});

/**
 * `bench`: compares the frame times of variants of the stage's settings in one run.
 */
export const benchCommand = Command.make(
  'bench',
  {
    ...placementFlags,
    name: schemaFlag(Primitive.String, 'name', CaptureName).pipe(Flag.withDefault('bench'), Flag.withDescription('The name the CSV profile is written under, in Saved/Profiling/CSV/: letters, digits, _, . and -')),
    rounds: schemaFlag(Primitive.Int, 'rounds', Schema.Int.check(atLeast(1))).pipe(Flag.withDefault(8), Flag.withDescription('Measure every variant in turn this many times, after one round more in which the game starts')),
    seconds: schemaFlag(Primitive.Finite, 'seconds', VariantSeconds).pipe(Flag.withDefault(2.5), Flag.withDescription('Run a variant for this many seconds in each round, 0.5 to 60')),
    variant: schemaFlag(Primitive.String, 'variant', BenchVariantText).pipe(
      Flag.atLeast(2),
      Flag.withMetavar('name=number,…'),
      Flag.withDescription('A variant to compare, two or more: base for the stage as it is, or the console variables it sets, joined by commas, as r.MegaLights.Allowed=0,Perihelion.Air.Haze=0. Each starts from the values the run began with'),
    ),
  },
  bench,
).pipe(
  Command.withDescription(
    "Compare the frame times of variants of the stage's settings in one run of the game, which alternates them round after round, since times of separate runs swing by up to two times: prints as JSON, for each, the median frame time, GPU total and every GPU pass, each with what its rounds' medians lie between, and the passes that read 0 in every frame",
  ),
);
