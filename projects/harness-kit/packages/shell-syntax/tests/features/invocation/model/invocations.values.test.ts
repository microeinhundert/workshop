import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { invocations } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The values of the program and arguments of every command of every invocation of a command line, where the walk knows
 * them.
 */
const valuesOf = (source: string) => {
  return Array.map(invocations(parse(source).script, TEST_LOCATION), ({ values }) => {
    return Array.map(values, (command) => {
      return Array.map(command, Option.getOrNull);
    });
  });
};

describe('the values of an invocation', () => {
  it('are each argument with the variables the line sets and a leading ~ expanded, none where the walk cannot know it', () => {
    assert.deepStrictEqual(valuesOf('D=/srv; git -C "$D/app" -C ~/x -C "$(pick)" -C $UNSET status'), [[['pick']], [['git', '-C', '/srv/app', '-C', `${TEST_LOCATION.environment.HOME}/x`, '-C', null, '-C', null, 'status']]]);
  });

  it('are those of the program behind its wrappers, one list per command of a pipe, in order', () => {
    assert.deepStrictEqual(valuesOf('D=/srv; sudo env A=1 ls $D | grep x'), [
      [
        ['ls', '/srv'],
        ['grep', 'x'],
      ],
    ]);
  });
});
