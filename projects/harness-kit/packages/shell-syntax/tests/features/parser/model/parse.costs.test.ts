import { assert, describe, it } from '@effect/vitest';
import { Function, MutableRef, pipe, String } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { makeMeter } from '#src/features/syntax/model/work-meter.ts';

/**
 * Work no text of these tests spends.
 */
const PLENTY = 1_000_000_000;

/**
 * The work the parse of a text takes.
 */
const parseCost = (source: string) => {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work: PLENTY,
  });

  parse(source, {
    backticks: 'substitution',
    meter,
  });

  return PLENTY - MutableRef.get(meter.left);
};

/**
 * A text of a hundred thousand characters without a meaning to the parser.
 */
const LONG = pipe('x', String.repeat(100_000));

describe('What parsing a text costs', () => {
  it('takes every character the parser passes: one word as long as it is', () => {
    assert.isAtLeast(parseCost(`ls ${LONG}`), LONG.length);
  });

  it('takes the text a heredoc is looked for in, each time one is, though none of it is read as words', () => {
    const [none, one, two] = [parseCost(`cat\n`), parseCost(`cat <<'A'\n${LONG}\nA\n`), parseCost(`cat <<'A' <<'B'\n${LONG}\nA\n${LONG}\nB\n`)];

    // The first search of two openers has both bodies before it, the second one.
    assert.isAtLeast(one - none, LONG.length);
    assert.isAtLeast(two - none, 3 * LONG.length);
  });
});
