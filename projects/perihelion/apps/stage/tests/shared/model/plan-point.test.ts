import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Option, Schema } from 'effect';

import { PlanPointText, planPointText } from '#src/shared/model/plan-point.ts';

/**
 * Decodes a point as a command line passes it.
 */
const decode = Schema.decodeOption(PlanPointText);

describe('Plan point', () => {
  it('decodes <x>,<y>,<z> in metres into a point of the stage plan, across, up and toward the audience, negative and fractional numbers too', () => {
    assert.deepStrictEqual(
      decode('-7.6,2.1,0.25'),
      Option.some({
        across: -7.6,
        toward: 0.25,
        up: 2.1,
      }),
    );
  });

  it.each([
    {
      text: '1,2',
    },
    {
      text: '1,2,3,4',
    },
    {
      text: 'x,y,z',
    },
    {
      text: '1,,3',
    },
    {
      text: '1,2,Infinity',
    },
  ])('decodes no point from $text', ({ text }) => {
    assertNone(decode(text));
  });

  it('writes a point as the engine reads it, <x>,<y>,<z>', () => {
    assert.strictEqual(
      planPointText({
        across: -1,
        toward: 0.25,
        up: 1.5,
      }),
      '-1,1.5,0.25',
    );
  });
});
