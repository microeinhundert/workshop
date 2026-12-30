import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { placedFields, type StageField, StageValue } from '#src/shared/model/reference/stage-field.ts';

/**
 * A field of the given name that holds a value.
 */
const fieldOf = (wireName: string, value: StageValue): StageField => {
  return {
    description: '',
    fallback: Option.none(),
    isRepeated: false,
    name: wireName,
    value,
    wireName,
  };
};

describe('placedFields', () => {
  it('places every field at its path, a list’s elements by [], each before the ones it holds', () => {
    const level = fieldOf('Level', StageValue.Switch());

    const look = fieldOf(
      'Look',
      StageValue.Group({
        fields: [level],
      }),
    );

    const heads = fieldOf(
      'Heads',
      StageValue.List({
        element: StageValue.Group({
          fields: [look],
        }),
        least: Option.none(),
        most: Option.none(),
      }),
    );

    const paths = Array.map(placedFields([heads], 'Command'), ({ path }) => {
      return path;
    });

    assert.deepStrictEqual(paths, ['Command.Heads', 'Command.Heads[].Look', 'Command.Heads[].Look.Level']);
  });
});
