import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { mergeEntries, overriddenEntries, requireConstructor, requireUniqueIds } from '#src/features/config/model/config-entries.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * The problem the demo tool names for an id listed twice.
 */
const repeated = (id: string) => {
  return `${id} twice`;
};

/**
 * The constructors of the demo tool, by name.
 */
const CONSTRUCTORS = [{ name: 'first' }, { name: 'second' }];

/**
 * An entry that uses the second constructor.
 */
const SECOND_ENTRY = {
  id: 'entry',
  use: 'second',
};

/**
 * An entry that uses a constructor the tool does not have.
 */
const THIRD_ENTRY = {
  id: 'entry',
  use: 'third',
};

describe('Config entries', () => {
  it('keeps entries whose ids are all different', () => {
    const entries = [{ id: 'one' }, { id: 'two' }];

    assertSuccess(requireUniqueIds(entries, repeated), entries);
  });

  it('names the first id listed twice', () => {
    assertFailure(requireUniqueIds([{ id: 'one' }, { id: 'two' }, { id: 'two' }, { id: 'one' }], repeated), 'two twice');
  });

  it('replaces an extended entry in place by the local entry with its id, then appends the new ones', () => {
    const merged = mergeEntries(
      [
        { id: 'one', level: 1 },
        { id: 'two', level: 1 },
      ],
      [
        { id: 'three', level: 1 },
        { id: 'one', level: 2 },
      ],
    );

    assert.deepStrictEqual(merged, [
      { id: 'one', level: 2 },
      { id: 'two', level: 1 },
      { id: 'three', level: 1 },
    ]);
  });

  it('pairs each extended entry with the local entry that overrides it, in the extended order', () => {
    const pairs = overriddenEntries(
      [
        { id: 'one', level: 1 },
        { id: 'two', level: 1 },
        { id: 'three', level: 1 },
      ],
      [
        { id: 'three', level: 3 },
        { id: 'one', level: 2 },
      ],
    );

    assert.deepStrictEqual(pairs, [
      {
        central: {
          id: 'one',
          level: 1,
        },
        local: {
          id: 'one',
          level: 2,
        },
      },
      {
        central: {
          id: 'three',
          level: 1,
        },
        local: {
          id: 'three',
          level: 3,
        },
      },
    ]);
  });

  it('finds the constructor an entry uses by its name', () => {
    assertSuccess(requireConstructor(DEMO_TOOL, CONSTRUCTORS, SECOND_ENTRY), CONSTRUCTORS[1]);
  });

  it('names the constructors the tool has when an entry uses another', () => {
    assertFailure(requireConstructor(DEMO_TOOL, CONSTRUCTORS, THIRD_ENTRY), 'the entry entry uses third, which is not a rule constructor of demo-kit (it has first, second)');
  });

  it('says the tool has no constructor when it has none', () => {
    assertFailure(requireConstructor(DEMO_TOOL, [], THIRD_ENTRY), 'the entry entry uses third, which is not a rule constructor of demo-kit (it has none)');
  });
});
