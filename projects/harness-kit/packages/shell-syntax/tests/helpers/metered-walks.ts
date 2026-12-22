import { Function, MutableRef } from 'effect';

import { commandLineWalk, possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { limitReached, makeMeter } from '#src/features/syntax/model/work-meter.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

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
