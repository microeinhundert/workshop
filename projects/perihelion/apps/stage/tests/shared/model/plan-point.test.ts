import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertTrue } from '@effect/vitest/utils';
import { Option, Result, Schema } from 'effect';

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
    {
      text: ' , , ',
    },
    {
      text: '1, ,3',
    },
    {
      text: ' 1,2,3',
    },
    {
      text: '0x10,2,3',
    },
    {
      text: '0b11,0o17,3',
    },
  ])('decodes no point from "$text"', ({ text }) => {
    assertNone(decode(text));
  });

  it('reads scientific notation as the number it writes, 1e3 as 1000 metres, since the template reads it as a decimal number', () => {
    assert.deepStrictEqual(
      decode('1e3,0,0'),
      Option.some({
        across: 1000,
        toward: 0,
        up: 0,
      }),
    );
  });

  it('writes a point as the engine reads it, <x>,<y>,<z>, which decodes back into the same point', () => {
    const point = {
      across: -1,
      toward: 0.25,
      up: 1.5,
    };

    assert.strictEqual(planPointText(point), '-1,1.5,0.25');
    assert.deepStrictEqual(decode(planPointText(point)), Option.some(point));
  });

  it('only decodes, so that one function writes a point', () => {
    assertTrue(
      Result.isFailure(
        Schema.encodeResult(PlanPointText)({
          across: 0,
          toward: 0,
          up: 0,
        }),
      ),
    );
  });
});
