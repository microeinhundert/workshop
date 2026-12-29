import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { requestBody } from '#src/features/take/model/request-body.ts';

/**
 * A request with one entry whose parameters are given.
 */
const requestWith = (parameters: { readonly [Name in string]: number }) => {
  return {
    functionName: 'SetFixtures',
    parameters: {
      Command: {
        Fixtures: [
          {
            Parameters: parameters,
          },
        ],
      },
    },
  };
};

describe('The body of a request', () => {
  it('is the example as it is written where the picture sets nothing of its own', () => {
    const example = requestWith({
      Tilt: 15,
    });

    assert.deepStrictEqual(requestBody(example, Option.none()), example);
  });

  it('has the picture’s own parameters set in each entry, and those of null left out', () => {
    const example = requestWith({
      Iris: 1,
      RotatingGobo: 3,
      Tilt: 15,
    });

    const own = Option.some({
      Iris: 0.3,
      RotatingGobo: null,
    });

    assert.deepStrictEqual(
      requestBody(example, own),
      requestWith({
        Iris: 0.3,
        Tilt: 15,
      }),
    );
  });
});
