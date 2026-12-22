import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { placedFields, type StageField, type StageValue } from '#src/shared/model/stage-field.ts';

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
    const level = fieldOf('Level', {
      kind: 'text',
    });

    const look = fieldOf('Look', {
      fields: [level],
      kind: 'group',
    });

    const heads = fieldOf('Heads', {
      element: {
        fields: [look],
        kind: 'group',
      },
      kind: 'list',
      most: Option.none(),
    });

    const paths = Array.map(placedFields([heads], 'Command'), ({ path }) => {
      return path;
    });

    assert.deepStrictEqual(paths, ['Command.Heads', 'Command.Heads[].Look', 'Command.Heads[].Look.Level']);
  });
});
