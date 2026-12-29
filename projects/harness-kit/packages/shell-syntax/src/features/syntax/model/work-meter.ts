import { Function, MutableRef, Option } from 'effect';

/**
 * What was being done when a reading reached a bound: the text parsed, the tree walked, or what the walk found judged.
 */
type MeteredStage = 'judging' | 'parsing' | 'walking';

/**
 * The bound a reading reached, the work it may do or the time it may take, and what was being done then.
 */
export interface LimitReached {
  readonly bound: 'deadline' | 'work';
  readonly during: MeteredStage;
}

/**
 * The bounds of a reading: the work it may do, and whether its time
 * is up, which the caller tells, since the parser reads no clock.
 */
interface MeterBounds {
  readonly isTimeUp: Function.LazyArg<boolean>;
  readonly work: number;
}

/**
 * The bound over everything the reading of one line does: the parser, every walk and what
 * judges their result take from one meter, so that no part of it is outside the bound.
 *
 * Work is counted in units of about 30 ns, up to twice that on the worst lines found: a character read, copied, joined
 * or hashed costs one, and what is made of characters (a token, a node, a command walked from a shell) the units its
 * making takes ({@link NODE_COST} and the walk's own). Whatever reads a text or a list of the line's own size takes its
 * length before it reads it, and what several shells read is taken for one after another, since the time is looked at
 * only where work is taken: a step taken as one is as long as the reading may go past its deadline. Past either bound
 * {@link spend} answers no for good: a lexer is then at the end of its text and a walk leaves out what it has not
 * walked, so that both end at once, and what they give is only a part, which a caller with a bound does not use.
 */
export interface Meter {
  readonly isTimeUp: Function.LazyArg<boolean>;
  /**
   * The work left; below zero once it is spent.
   */
  readonly left: MutableRef.MutableRef<number>;
  /**
   * The work left at which the time is asked for next.
   */
  readonly nextLook: MutableRef.MutableRef<number>;
  readonly reached: MutableRef.MutableRef<Option.Option<LimitReached>>;
}

/**
 * What making a token or a node of the syntax tree costs beside its characters.
 */
export const NODE_COST = 160;

/**
 * The work between two looks at the time: well under a millisecond, so that a deadline is met as closely as the longest
 * step between two charges allows, and seldom enough that asking costs nothing beside the work.
 */
const LOOK_INTERVAL = 10_000;

/**
 * A meter with the given bounds, nothing spent.
 */
export const makeMeter = ({ isTimeUp, work }: MeterBounds): Meter => {
  return {
    isTimeUp,
    left: MutableRef.make(work),
    nextLook: MutableRef.make(work - LOOK_INTERVAL),
    reached: MutableRef.make(Option.none()),
  };
};

/**
 * A meter without bounds, for a caller that reads a line whatever it costs.
 */
export const unboundedMeter = () => {
  return makeMeter({
    isTimeUp: Function.constFalse,
    work: Number.POSITIVE_INFINITY,
  });
};

/**
 * The bound a reading reached, none while it may go on.
 */
export const limitReached = ({ reached }: Meter) => {
  return MutableRef.get(reached);
};

/**
 * Whether a reading reached a bound, so that nothing more of it is done.
 */
export const isSpent = (meter: Meter) => {
  return Option.isSome(limitReached(meter));
};

/**
 * The bound a meter stands at, if any.
 */
const boundAt = ({ isTimeUp, left }: Meter): Option.Option<LimitReached['bound']> => {
  if (MutableRef.get(left) < 0) {
    return Option.some('work');
  }

  if (isTimeUp()) {
    return Option.some('deadline');
  }

  return Option.none();
};

/**
 * Looks at both bounds, and tells whether the reading may go on; once one is reached, every later step looks again.
 */
const mayGoOn = (meter: Meter, during: MeteredStage) => {
  if (isSpent(meter)) {
    return false;
  }

  const bound = boundAt(meter);

  MutableRef.set(
    meter.reached,
    Option.map(bound, (known) => {
      return {
        bound: known,
        during,
      };
    }),
  );
  MutableRef.set(meter.nextLook, Option.isSome(bound) ? Number.POSITIVE_INFINITY : MutableRef.get(meter.left) - LOOK_INTERVAL);

  return Option.isNone(bound);
};

/**
 * Takes work from what a reading may still do, before it is done, and tells whether it may go on.
 */
export const spend = (meter: Meter, work: number, during: MeteredStage) => {
  const left = MutableRef.get(meter.left) - work;

  MutableRef.set(meter.left, left);

  if (left >= MutableRef.get(meter.nextLook) && left >= 0) {
    return true;
  }

  return mayGoOn(meter, during);
};
