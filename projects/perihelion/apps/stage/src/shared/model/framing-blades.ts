import type { FramingBlade } from '@microeinhundert/perihelion-remote-control';
import { Array, Function, Option } from 'effect';

/**
 * The framing blades the flags give, clockwise from the top (top, right, bottom, left), as the list the stage reads:
 * up to the last blade given, each blade before it that is not given as `{}`, which keeps it; none where no blade is
 * given.
 */
export const framingOf = (blades: readonly Option.Option<FramingBlade>[]): Option.Option<readonly FramingBlade[]> => {
  return Option.map(Array.findLastIndex(blades, Option.isSome), (last) => {
    return Array.map(Array.take(blades, last + 1), Option.getOrElse(Function.constant({})));
  });
};
