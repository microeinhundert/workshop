import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { stateName } from '#src/features/session/model/state-name.ts';

describe('stateName', () => {
  it.each([
    {
      case: 'keeps a Claude Code session id',
      name: '0f6c2a1e-3b4d-4c5e-9f00-1a2b3c4d5e6f',
      want: '0f6c2a1e-3b4d-4c5e-9f00-1a2b3c4d5e6f',
    },
    {
      case: 'drops every character outside letters, digits, `_` and `-`',
      name: 'a b/c.d$e_f-g',
      want: 'abcde_f-g',
    },
    {
      case: 'names an empty session `shared`',
      name: '',
      want: 'shared',
    },
    {
      case: 'names a session of nothing but other characters `shared`',
      name: '../..',
      want: 'shared',
    },
  ])('$case', ({ name, want }) => {
    assert.strictEqual(stateName(name), want);
  });

  it('cuts a long name at 64 characters', () => {
    assert.strictEqual(stateName(pipe('x', String.repeat(100))), pipe('x', String.repeat(64)));
  });

  it('a session id with a path in it names one folder, never a path', () => {
    assert.strictEqual(stateName('../../etc/passwd'), 'etcpasswd');
  });
});
