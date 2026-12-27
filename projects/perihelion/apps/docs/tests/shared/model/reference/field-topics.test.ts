import { assert, describe, it } from '@effect/vitest';
import { type StageField, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, String } from 'effect';

import { byTopic } from '#src/shared/model/reference/field-topics.ts';

/**
 * Fields of the client's names given, of which only the names matter here.
 */
const fieldsNamed = (names: readonly string[]) => {
  return Array.map(names, (name): StageField => {
    return {
      description: '',
      fallback: Option.none(),
      isRepeated: false,
      name,
      value: StageValue.Switch(),
      wireName: String.capitalize(name),
    };
  });
};

/**
 * The topics of the fields named, in their order.
 */
const topicsOf = (names: readonly string[]) => {
  return Option.map(
    byTopic(fieldsNamed(names)),
    Array.map(([topic]) => {
      return topic;
    }),
  );
};

/**
 * Fields of a head, of a layer and of a truss, with the topics of each.
 */
const TOPICS: readonly {
  readonly names: readonly string[];
  readonly topics: Option.Option<readonly string[]>;
}[] = [
  {
    names: ['zoom', 'pan', 'moveSpeed'],
    topics: Option.some(['Position', 'Beam']),
  },
  {
    names: ['effects', 'blend', 'beats', 'generator', 'count', 'name'],
    topics: Option.some(['What it draws', 'Form', 'Movement', 'Light and colour', 'Effects']),
  },
  {
    names: ['travel', 'zoom'],
    topics: Option.none(),
  },
];

// Not held here: the topic of a field no case names, which is a matter of taste.
describe('byTopic', () => {
  it.each(TOPICS)('groups $names by what they are about', ({ names, topics }) => {
    assert.deepStrictEqual(topicsOf(names), topics);
  });
});
