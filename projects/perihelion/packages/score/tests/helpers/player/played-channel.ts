import { Array, Function, Number, Option, Predicate, Tuple } from 'effect';

import type { PlayedChannel, PlayedPhaser, PlayedSelection } from '#tests/helpers/player/played-documents.ts';

/**
 * The place of a head in what an entry picks.
 */
export interface Place {
  readonly isMirrored: boolean;
  readonly of: number;
  readonly place: number;
}

/**
 * The number of an Onset's step where a Clip steps on Onsets, and nothing where it follows the beat.
 */
export type Stepped = Option.Option<number>;

/**
 * What a phaser is read at: the clock of its Clip, the place of a head and the Onset's step.
 */
export interface Reading {
  readonly clock: number;
  readonly place: Place;
  readonly stepped: Stepped;
}

/**
 * A value on the way from one to another.
 */
export const between = (from: number, to: number, share: number) => {
  return from + (to - from) * share;
};

/**
 * The element of a list at an index that the list has.
 */
const at = <Element>(values: readonly Element[], index: number) => {
  return Option.getOrThrow(Array.get(values, index));
};

/**
 * The place of a block among the wings of a selection, whose second wings count back from their last head.
 */
const placeInWing = (block: number, blocks: number, wings: number): Place => {
  const of = Math.ceil(blocks / wings);
  const wing = Math.floor(block / of);
  const along = block % of;

  if (wing % 2 === 0) {
    return {
      isMirrored: false,
      of,
      place: along,
    };
  }

  return {
    isMirrored: true,
    of,
    place: Number.min(of, blocks - wing * of) - 1 - along,
  };
};

/**
 * `places`: the place of the head with a number among `count`, or nothing where the selection does not pick it.
 */
export const placeOf = (number: number, count: number, { Blocks = 1, Every = 1, Groups = 0, Offset = 0, Wings = 1 }: PlayedSelection): Option.Option<Place> => {
  const picked = number - Offset;

  if (picked < 0 || picked % Every !== 0) {
    return Option.none();
  }

  const blocks = Math.floor((count - 1 - Offset) / Every / Blocks) + 1;
  const placed = placeInWing(Math.floor(picked / Every / Blocks), blocks, Wings);

  if (Groups === 0) {
    return Option.some(placed);
  }

  return Option.some({
    isMirrored: placed.isMirrored,
    of: Number.min(placed.of, Groups),
    place: placed.place % Groups,
  });
};

/**
 * `spread`: the value of some at a place.
 */
const spreadAt = (values: readonly number[], isStepped: boolean, { of, place }: Place) => {
  if (isStepped) {
    return at(values, Math.floor((place * values.length) / of));
  }

  const along = Option.getOrElse(Number.divide(place * (values.length - 1), of - 1), Function.constant(0));
  const lower = Math.floor(along);

  return between(at(values, lower), at(values, Number.min(lower + 1, values.length - 1)), along - lower);
};

/**
 * `phase`: how many passes a place runs behind.
 */
const delayOf = (phases: readonly number[], { of, place }: Place) => {
  const first = Option.getOrElse(Array.head(phases), Function.constant(0));
  const last = Option.getOrElse(Array.last(phases), Function.constant(0));

  const across = (last - first) / 360;
  const gaps = across !== 0 && across % 1 === 0 ? of : of - 1;

  return first / 360 + Option.getOrElse(Number.divide(across * place, gaps), Function.constant(0));
};

/**
 * `phaser`: the value at a share of the pass, counted in the widths of the steps.
 */
const stepValueAt = (steps: PlayedPhaser['Steps'], along: number) => {
  const [, walked] = Array.mapAccum(steps, 0, (start, { Transition = 1, Value, Width = 1 }, index) => {
    const before = at(steps, (index + steps.length - 1) % steps.length);
    const passed = Option.getOrElse(Number.divide((along - start) / Width, Transition), Function.constant(1));

    return Tuple.make(start + Width, {
      end: start + Width,
      value: between(before.Value, Value, Number.min(passed, 1)),
    });
  });

  const reached = Array.findFirst(walked, ({ end }) => {
    return along < end;
  });

  return Option.getOrThrow(reached).value;
};

/**
 * `phaser`: the value at a clock, or that of an Onset's step (`step`).
 */
const phaserAt = ({ Beats = 4, Phases = [], Steps }: PlayedPhaser, { clock, place, stepped }: Reading) => {
  const delay = delayOf(Phases, place);

  if (Option.isSome(stepped)) {
    const step = stepped.value - Math.floor(delay * Steps.length + 0.5);

    return at(Steps, ((step % Steps.length) + Steps.length) % Steps.length).Value;
  }

  const turns = clock / Beats - delay;

  const widths = Array.map(Steps, ({ Width = 1 }) => {
    return Width;
  });

  return stepValueAt(Steps, (turns - Math.floor(turns)) * Number.sumAll(widths));
};

/**
 * What a Clip's entries have set a channel to so far: its base, and the swing that rides on it.
 */
export interface Setting {
  readonly base: Option.Option<number>;

  /**
   * Whether it stands at a value of a list, and nothing in it moves.
   */
  readonly isStill: boolean;
  readonly swing: number;
}

/**
 * `entries` and `swing`: what a channel is set to by an entry over what the one before it set.
 */
export const settingOf = ({ bIsStepped = false, Phaser, Swing, Values }: PlayedChannel, before: Setting, reading: Reading): Setting => {
  const swing = Predicate.isUndefined(Swing) ? 0 : phaserAt(Swing, reading);

  if (Predicate.isNotUndefined(Values)) {
    return {
      base: Option.some(spreadAt(Values, bIsStepped, reading.place)),
      isStill: Predicate.isUndefined(Swing),
      swing,
    };
  }

  if (Predicate.isNotUndefined(Phaser)) {
    return {
      base: Option.some(phaserAt(Phaser, reading)),
      isStill: false,
      swing,
    };
  }

  return {
    base: before.base,
    isStill: false,
    swing,
  };
};
