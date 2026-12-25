import { Array, Function, Option, Result, Schema, Struct } from 'effect';

import { type BenchRequest, type BenchVariant, variantText } from '#src/features/profile/model/bench-variant.ts';
import { type GpuReport, VariantReport } from '#src/features/profile/model/gpu-report.ts';
import { BenchIncomplete } from '#src/features/profile/model/profile-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * What `bench` prints: how many frames of its profile hold the GPU's passes, where the profile is, and what the frames
 * of each variant took, under the settings it ran with as the command line named them.
 */
export const BenchReport = Schema.Struct({
  frames: Schema.Int,
  profile: Schema.String,
  variants: Schema.Array(
    Schema.Struct({
      ...Struct.omit(VariantReport.fields, ['variant']),
      settings: Schema.String,
    }),
  ),
});

/**
 * What a bench measured.
 */
export type BenchReport = typeof BenchReport.Type;

/**
 * How many rounds of the variant at the index the profile holds passes of.
 */
const roundsOf = ({ variants }: GpuReport, index: number) => {
  return Option.match(
    Array.findFirst(variants, ({ variant }) => {
      return variant === index;
    }),
    {
      onNone: Function.constant(0),
      onSome: ({ rounds }) => {
        return rounds?.count ?? 0;
      },
    },
  );
};

/**
 * What is missing of the variants whose rounds the profile does not all hold, in words, for a message.
 */
const missingRounds = (report: GpuReport, { rounds, variants }: BenchRequest) => {
  return Array.filterMap(variants, (variant: BenchVariant, index) => {
    const held = roundsOf(report, index);

    if (held >= rounds) {
      return Result.failVoid;
    }

    return Result.succeed(`of ${held} of the ${rounds} rounds of variant ${variantText(variant)}`);
  });
};

/**
 * The report of a bench from what its profile holds, each variant named by its settings. Fails with `BenchIncomplete`,
 * naming each variant with fewer rounds than it was to run, since its median would then stand for another stretch of
 * the run than the others'.
 */
export const requireBenchReport = (profile: string, report: GpuReport, request: BenchRequest): Result.Result<BenchReport, BenchIncomplete> => {
  const missing = missingRounds(report, request);

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return Result.fail(
      BenchIncomplete.make({
        message: `${profile} holds the GPU's passes ${spokenList(missing)}: the run ended early, or a round is shorter than its frames. Run it again, with longer --seconds.`,
      }),
    );
  }

  const variants = Array.zipWith(report.variants, request.variants, ({ variant: _variant, ...measured }, asked) => {
    return {
      ...measured,
      settings: variantText(asked),
    };
  });

  return Result.succeed({
    frames: report.frames,
    profile,
    variants,
  });
};
