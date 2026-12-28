import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { partsWithoutSummary } from '#tests/helpers/parts-without-summary.ts';

/**
 * Stories whose comment over `meta` has these lines, below a constant with a comment of its own.
 */
const storiesWith = (...lines: readonly string[]) => {
  const comment = Array.map(lines, (line) => {
    return ` *${line}\n`;
  });

  return {
    file: 'rule.stories.tsx',
    text: `/**\n * A label.\n *\n * @summary Not of the part.\n */\nconst LABEL = 'Start';\n\n/**\n${Array.join(comment, '')} */\nconst meta = preview.meta({});\n`,
  };
};

describe('partsWithoutSummary', () => {
  it('takes a summary of one line, also with another tag after it', () => {
    const last = storiesWith(' The line of a page.', '', ' @summary Parts two things.');
    const between = storiesWith(' @summary Parts two things.', ' @see Page');
    const apart = storiesWith(' @summary Parts two things.', '', ' @see Page');

    assert.deepStrictEqual(partsWithoutSummary([last, between, apart]), []);
  });

  it('names stories without a summary over `meta`', () => {
    assert.deepStrictEqual(partsWithoutSummary([storiesWith(' The line of a page.')]), ['rule.stories.tsx']);
  });

  it('names stories whose summary is empty', () => {
    assert.deepStrictEqual(partsWithoutSummary([storiesWith(' @summary')]), ['rule.stories.tsx']);
  });

  it('names stories whose summary goes on over a second line', () => {
    assert.deepStrictEqual(partsWithoutSummary([storiesWith(' @summary Parts two things,', ' once on a page.')]), ['rule.stories.tsx']);
  });

  it('names stories whose summary goes on after an empty line', () => {
    assert.deepStrictEqual(partsWithoutSummary([storiesWith(' @summary Parts two things.', '', ' Once on a page.')]), ['rule.stories.tsx']);
  });

  it('names stories with more than one summary', () => {
    const long = storiesWith(' @summary Parts two things,', ' once on a page.', ' @summary Parts two things.');
    const short = storiesWith(' @summary Parts two things.', ' @summary Stands once on a page.');

    assert.deepStrictEqual(partsWithoutSummary([long, short]), ['rule.stories.tsx', 'rule.stories.tsx']);
  });

  it('names stories without a comment over `meta`', () => {
    const stories = {
      file: 'rule.stories.tsx',
      text: 'const meta = preview.meta({});\n',
    };

    assert.deepStrictEqual(partsWithoutSummary([stories]), ['rule.stories.tsx']);
  });
});
