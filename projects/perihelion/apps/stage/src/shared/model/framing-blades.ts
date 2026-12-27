import type { FramingBlade } from '@microeinhundert/perihelion-remote-control';
import { Array, Function, Option, Struct } from 'effect';

/**
 * A framing blade as its two flags give it, each part none where its flag is not given: how far it is in, and its
 * angle against its edge of the gate.
 */
export interface BladeParts {
  readonly angle: Option.Option<NonNullable<FramingBlade['angle']>>;
  readonly insertion: Option.Option<NonNullable<FramingBlade['insertion']>>;
}

/**
 * A blade with the parts its flags give, none where neither is given.
 */
const bladeOf = ({ angle, insertion }: BladeParts): Option.Option<FramingBlade> => {
  if (Option.isNone(angle) && Option.isNone(insertion)) {
    return Option.none();
  }

  const angled = Option.match(angle, {
    onNone: Function.constant({}),
    onSome: (value) => {
      return {
        angle: value,
      };
    },
  });

  const inserted = Option.match(insertion, {
    onNone: Function.constant({}),
    onSome: (value) => {
      return {
        insertion: value,
      };
    },
  });

  return Option.some(Struct.assign(angled, inserted));
};

/**
 * The framing blades the flags give, clockwise from the top (top, right, bottom, left), as the list the stage reads:
 * up to the last blade with a part given, each blade with the parts given (the stage keeps the other), and each blade
 * before it with none as `{}`, which keeps it; none where no part of any blade is given.
 */
export const framingOf = (blades: readonly BladeParts[]): Option.Option<readonly FramingBlade[]> => {
  const given = Array.map(blades, bladeOf);

  return Option.map(Array.findLastIndex(given, Option.isSome), (last) => {
    return Array.map(Array.take(given, last + 1), Option.getOrElse(Function.constant({})));
  });
};
