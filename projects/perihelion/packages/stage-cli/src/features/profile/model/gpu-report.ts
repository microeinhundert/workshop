import { Array, Function, Number, Option, Order, pipe, Predicate, Record, Result, Schema, String, Tuple } from 'effect';

import type { CsvProfile, ProfiledFrame } from '#src/features/profile/model/csv-profile.ts';
import { median } from '#src/shared/model/percentile.ts';

/**
 * The places a time in milliseconds is given to: a microsecond.
 */
const PLACES = 3;

/**
 * What the medians of a variant's rounds lie between, in milliseconds.
 */
const Spread = Schema.Struct({
  highest: Schema.Finite,
  lowest: Schema.Finite,
});

/**
 * What the frames of one setting took: how many hold the GPU's passes, and over those the
 * median frame time, GPU total and time of each pass by its name, the costliest first, in
 * milliseconds, and the passes that read 0 in each of them, whose work the engine may have
 * counted elsewhere, as to `Unaccounted`; for a variant of an alternated run its number and what the
 * medians of its rounds lie between, which says how far a difference between two variants can be trusted.
 */
export const VariantReport = Schema.Struct({
  emptyPasses: Schema.Array(Schema.String),
  frameMs: Schema.Finite,
  frames: Schema.Int,
  gpuMs: Schema.Finite,
  passesMs: Schema.Record(Schema.String, Schema.Finite),
  rounds: Schema.optionalKey(
    Schema.Struct({
      count: Schema.Int,
      frameMs: Spread,
      gpuMs: Spread,
      passesMs: Schema.Record(Schema.String, Spread),
    }),
  ),
  variant: Schema.optionalKey(Schema.Int),
});

/**
 * What the frames of one setting took.
 */
type VariantReport = typeof VariantReport.Type;

/**
 * What `profile gpu` prints: how many frames of the profile hold the GPU's passes, and what they took, by variant.
 */
export const GpuReport = Schema.Struct({
  frames: Schema.Int,
  variants: Schema.Array(VariantReport),
});

/**
 * What the frames of a profile took, by variant.
 */
export type GpuReport = typeof GpuReport.Type;

/**
 * The mark `Perihelion.Alternate` leaves in the frame it switches to a variant in.
 */
const VARIANT_MARK = /PerihelionBench\/Variant (\d+)/u;

/**
 * The variant a frame switches to, none where it switches to none.
 */
export const variantAt = ({ events }: Pick<ProfiledFrame, 'events'>) => {
  return pipe(
    String.match(events, VARIANT_MARK),
    Option.flatMap(([, variant]) => {
      return Option.fromUndefinedOr(variant);
    }),
    Option.flatMap(Number.parse),
  );
};

/**
 * Whether a frame holds the GPU's passes: the last two or three of a profile
 * do not, since the engine writes them before the GPU's times came back.
 */
const holdsPasses = ({ passesMs }: ProfiledFrame) => {
  return Array.some(passesMs, Number.isGreaterThan(0));
};

/**
 * The frames of one round of a variant, in the order they ran.
 */
interface Round {
  readonly frames: readonly ProfiledFrame[];
  readonly variant: Option.Option<number>;
}

/**
 * The variant the frames before a profile's first mark ran: `Perihelion.Alternate` switches to variant 0 before the
 * profile's first frame, whose mark is then lost, so they are its frames where the first mark is another variant's;
 * where it is variant 0's own, they are the run's start, and none where there is no mark at all.
 */
const variantBeforeMarks = (frames: readonly ProfiledFrame[]) => {
  return pipe(Array.findFirst(frames, variantAt), Option.filter(Number.isGreaterThan(0)), Option.as(0));
};

/**
 * Whether a frame switches to a variant after variant 0.
 */
const switchesOnward = (frame: ProfiledFrame) => {
  return Option.exists(variantAt(frame), Number.isGreaterThan(0));
};

/**
 * Whether a frame switches to variant 0.
 */
const switchesToFirst = (frame: ProfiledFrame) => {
  return Option.contains(variantAt(frame), 0);
};

/**
 * A profile of an alternated run without its first round, from the frame that switches back to variant 0 on: the game
 * starts in that round, and its frames say nothing of the variants. Without a frame where the run ended before.
 */
export const afterFirstRound = ({ frames, passes }: CsvProfile): CsvProfile => {
  return {
    frames: pipe(frames, Array.dropWhile(Predicate.not(switchesOnward)), Array.dropWhile(Predicate.not(switchesToFirst))),
    passes,
  };
};

/**
 * The rounds of the frames, each from a frame that switches to a variant to the next that does.
 */
const roundsOf = (frames: readonly ProfiledFrame[]) => {
  const marks = Array.filterMap(frames, (frame, index) => {
    return Result.fromOption(Option.as(variantAt(frame), index), Function.constVoid);
  });

  const starts = Array.dedupe([0, ...marks]);

  return Array.map(starts, (start, index): Round => {
    const end = Option.getOrElse(Array.get(starts, index + 1), Function.constant(frames.length));

    return {
      frames: pipe(frames, Array.drop(start), Array.take(end - start), Array.filter(holdsPasses)),
      variant: pipe(
        Array.get(frames, start),
        Option.flatMap(variantAt),
        Option.orElse(() => {
          return variantBeforeMarks(frames);
        }),
      ),
    };
  });
};

/**
 * The median of what the frames took.
 */
const medianBy = (frames: readonly ProfiledFrame[], timeOf: (frame: ProfiledFrame) => number) => {
  return Number.round(median(Array.map(frames, timeOf)), PLACES);
};

/**
 * The frame time of a frame.
 */
const frameTime = ({ frameMs }: ProfiledFrame) => {
  return frameMs;
};

/**
 * The GPU's total of a frame.
 */
const gpuTime = ({ gpuMs }: ProfiledFrame) => {
  return gpuMs;
};

/**
 * The time of the pass at the index in a frame.
 */
const passTime = (index: number) => {
  return ({ passesMs }: ProfiledFrame) => {
    return passesMs[index] ?? 0;
  };
};

/**
 * What the medians of the rounds lie between.
 */
const spreadOf = (rounds: readonly [Round, ...Round[]], timeOf: (frame: ProfiledFrame) => number) => {
  const medians = Array.map(rounds, ({ frames }) => {
    return medianBy(frames, timeOf);
  });

  return {
    highest: Array.max(medians, Order.Number),
    lowest: Array.min(medians, Order.Number),
  };
};

/**
 * The median time of every pass over the frames, by its name, the costliest first.
 */
const passMedians = (passes: readonly string[], frames: readonly ProfiledFrame[]) => {
  const medians = Array.map(passes, (pass, index) => {
    return Tuple.make(pass, medianBy(frames, passTime(index)));
  });

  return Record.fromEntries(Array.sortWith(medians, Tuple.get(1), Order.flip(Order.Number)));
};

/**
 * What the medians of the rounds lie between for every pass, by its name.
 */
const passSpreads = (passes: readonly string[], rounds: readonly [Round, ...Round[]]) => {
  return Record.fromEntries(
    Array.map(passes, (pass, index) => {
      return Tuple.make(pass, spreadOf(rounds, passTime(index)));
    }),
  );
};

/**
 * The passes that read 0 in every one of the frames.
 */
const emptyPassesOf = (passes: readonly string[], frames: readonly ProfiledFrame[]) => {
  return Array.filter(passes, (_pass, index) => {
    return Array.every(frames, (frame) => {
      return passTime(index)(frame) === 0;
    });
  });
};

/**
 * What the frames of the rounds took together.
 */
const settingReport = (passes: readonly string[], rounds: readonly Round[]): VariantReport => {
  const frames = Array.flatMap(rounds, (round) => {
    return round.frames;
  });

  return {
    emptyPasses: emptyPassesOf(passes, frames),
    frameMs: medianBy(frames, frameTime),
    frames: Array.length(frames),
    gpuMs: medianBy(frames, gpuTime),
    passesMs: passMedians(passes, frames),
  };
};

/**
 * What the rounds of a variant took, together and by round.
 */
const variantReport = (passes: readonly string[], rounds: readonly [Round, ...Round[]], variant: number): VariantReport => {
  return {
    ...settingReport(passes, rounds),
    rounds: {
      count: Array.length(rounds),
      frameMs: spreadOf(rounds, frameTime),
      gpuMs: spreadOf(rounds, gpuTime),
      passesMs: passSpreads(passes, rounds),
    },
    variant,
  };
};

/**
 * The variants of the rounds, each once, in their order.
 */
const variantsOf = (rounds: readonly Round[]) => {
  const variants = Array.map(rounds, ({ variant }) => {
    return variant;
  });

  return pipe(Array.getSomes(variants), Array.dedupe, Array.sort(Order.Number));
};

/**
 * What the frames of a profile that hold the GPU's passes took: of every variant of a run that
 * alternated its settings (`Perihelion.Alternate`), told apart by the marks it leaves in the profile, or
 * of all of them where it did not. A pass of a frame is what the GPU did for it, while its total is that
 * of the frame before, so the two are read as medians over many frames and never subtracted within one.
 */
export const gpuReport = ({ frames, passes }: CsvProfile): GpuReport => {
  const rounds = Array.filter(roundsOf(frames), (round) => {
    return Array.isReadonlyArrayNonEmpty(round.frames);
  });

  const marked = Array.filterMap(variantsOf(rounds), (variant) => {
    const own = Array.filter(rounds, (round) => {
      return Option.contains(round.variant, variant);
    });

    if (!Array.isReadonlyArrayNonEmpty(own)) {
      return Result.failVoid;
    }

    return Result.succeed(variantReport(passes, own, variant));
  });

  const variants = Array.isReadonlyArrayNonEmpty(marked) ? marked : [settingReport(passes, rounds)];

  return {
    frames: Number.sumAll(
      Array.map(variants, (variant) => {
        return variant.frames;
      }),
    ),
    variants,
  };
};
