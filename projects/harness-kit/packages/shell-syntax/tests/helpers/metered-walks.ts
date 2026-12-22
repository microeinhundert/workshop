import { Function, MutableRef, Option, Predicate } from 'effect';

import { commandLineWalk, possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { limitReached, makeMeter } from '#src/features/syntax/model/work-meter.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The work a text of a few characters may take to parse: a thousand times what it takes, so that only a parser that
 * stands still spends it.
 */
const FEW_CHARACTERS = 1_000_000;

/**
 * A short text parsed as a shell parses it, within the work a short one may take: a parser that stands still at a
 * character ends there, so that a test of it fails where it would never end. Whether it got to the end of the text says
 * `reachedEnd`: neither the meter nor an error stopped it.
 */
export const parseShort = (source: string) => {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work: FEW_CHARACTERS,
  });

  const result = parse(source, {
    backticks: 'substitution',
    meter,
  });

  const isStopped = Predicate.isTagged(result, 'Partial') && Option.isSome(result.stop);

  return {
    reachedEnd: !isStopped && Option.isNone(limitReached(meter)),
    result,
  };
};

/**
 * A line read as a guard reads it, parsed once and walked as it is written, then through the shells it may leave, all
 * of it from one meter with the given work: both walks, the bound they reached, if any, and the work they took.
 */
export const meteredReading = (source: string, work: number) => {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work,
  });

  const { script } = parse(source, {
    backticks: 'text',
    meter,
  });

  const written = commandLineWalk(script, TEST_LOCATION, meter);
  const possible = possibleWalk(script, TEST_LOCATION, meter);

  return {
    limit: limitReached(meter),
    possible,
    spent: work - MutableRef.get(meter.left),
    written,
  };
};
