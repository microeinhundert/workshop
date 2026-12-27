import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { limitOutput, showAll } from '#src/features/scoped-check/model/output-limit.ts';

describe('limitOutput', () => {
  it('200 distinct lines give 119 lines and the count of the hidden ones', () => {
    const lines = Array.makeBy(200, (index) => {
      return `  ${index}:1  error  Unexpected thing ${index}  no-thing`;
    });

    const limited = limitOutput(`${Array.join(lines, '\n')}\n`, showAll, {
      maxLineChars: 300,
      maxLines: 120,
    });

    assert.strictEqual(limited.lines.length, 120);
    assert.deepStrictEqual(Array.get(limited.lines, 118), Array.get(lines, 118));
    assert.deepStrictEqual(Array.get(limited.lines, 119), Option.some('(81 further lines hidden)'));
    assert.isTrue(limited.shortened);
  });
});
