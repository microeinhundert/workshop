import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, String } from 'effect';

import { boundOutput, type OutputBounds } from '#src/features/stop-command/model/output-bound.ts';

/**
 * The bounds of the reference harness's lint report: 120 lines of at most 300 characters, tsc diagnostics deduplicated.
 */
const TSC_BOUNDS: OutputBounds = {
  dedupe: 'tsc',
  maxLineChars: 300,
  maxLines: 120,
};

/**
 * The given lines as one output text.
 */
const outputOf = (lines: readonly string[]) => {
  return `${Array.join(lines, '\n')}\n`;
};

describe('boundOutput', () => {
  it('a 5000-character diagnostic repeated 9 times is cut and listed once', () => {
    const message = pipe('x', String.repeat(5000));

    const lines = Array.makeBy(9, (index) => {
      return `src/form.ts(${index + 1},3): error TS2322: ${message}`;
    });

    const bounded = boundOutput(outputOf(lines), TSC_BOUNDS);

    const line = Array.join(bounded.lines, '\n');

    assert.strictEqual(bounded.lines.length, 1);
    assert.include(line, '... [4732 more characters cut] [+8 more locations, same message]');
    assert.isTrue(bounded.shortened);
  });

  it('distinct diagnostics all survive', () => {
    const lines = ['src/a.ts(1,1): error TS2322: Type A is wrong.', 'src/b.ts(2,2): error TS2339: Property b is missing.'];

    const bounded = boundOutput(outputOf(lines), TSC_BOUNDS);

    assert.deepStrictEqual(bounded.lines, lines);
    assert.isFalse(bounded.shortened);
  });

  it('17 locations of one tsc message collapse with a count, behind a turbo prefix and with their continuation lines', () => {
    const lines = Array.flatMap(Array.range(1, 17), (line) => {
      return [`web:lint: src/form.ts(${line},5): error TS2345: Argument is not assignable.`, 'web:lint:   The expected type comes from here.'];
    });

    const bounded = boundOutput(outputOf(lines), TSC_BOUNDS);

    assert.deepStrictEqual(bounded.lines, ['web:lint: src/form.ts(1,5): error TS2345: Argument is not assignable. [+16 more locations, same message]', 'web:lint:   The expected type comes from here.']);
    assert.isTrue(bounded.shortened);
  });

  it('200 distinct lines give 119 lines and the count of the hidden ones', () => {
    const lines = Array.makeBy(200, (index) => {
      return `  ${index}:1  error  Unexpected thing ${index}  no-thing`;
    });

    const bounded = boundOutput(outputOf(lines), TSC_BOUNDS);

    assert.strictEqual(bounded.lines.length, 120);
    assert.deepStrictEqual(Array.get(bounded.lines, 118), Array.get(lines, 118));
    assert.deepStrictEqual(Array.get(bounded.lines, 119), Option.some('(81 further lines hidden)'));
  });

  it('identical stylish lines under different headings all survive', () => {
    const lines = ['/work/a.ts', '  1:1  error  Unexpected console statement  no-console', '/work/b.ts', '  1:1  error  Unexpected console statement  no-console'];

    const bounded = boundOutput(outputOf(lines), TSC_BOUNDS);

    assert.deepStrictEqual(bounded.lines, lines);
  });

  it('without tsc deduplication, repeated diagnostics are kept', () => {
    const lines = ['src/a.ts(1,1): error TS2322: Same.', 'src/a.ts(2,1): error TS2322: Same.'];

    const bounded = boundOutput(outputOf(lines), {
      ...TSC_BOUNDS,
      dedupe: 'none',
    });

    assert.deepStrictEqual(bounded.lines, lines);
  });
});
