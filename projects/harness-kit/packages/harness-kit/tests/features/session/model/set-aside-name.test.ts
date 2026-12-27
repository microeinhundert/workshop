import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { readSetAsideName, type SetAside, setAsideName } from '#src/features/session/model/set-aside-name.ts';

describe('The name of a folder a sweep took', () => {
  it.each<
    Pick<SetAside, 'step'> & {
      readonly isRemoving: boolean;
    }
  >([
    {
      isRemoving: false,
      step: 'swept',
    },
    {
      isRemoving: true,
      step: 'removing',
    },
  ])('says the session, the time and the step where it is $step', ({ isRemoving, step }) => {
    const name = setAsideName({
      now: 1234,
      session: 'a-session',
      step,
      token: 'token',
    });

    assert.deepStrictEqual(
      readSetAsideName(name),
      Option.some({
        isRemoving,
        session: 'a-session',
        time: Option.some(1234),
      }),
    );
  });

  it('says no time where it holds none', () => {
    assert.deepStrictEqual(
      readSetAsideName('a-session.swept-token'),
      Option.some({
        isRemoving: false,
        session: 'a-session',
        time: Option.none(),
      }),
    );
  });

  it.each([
    {
      name: 'a-session',
    },
    {
      name: 'a-swept-1234-token',
    },
    {
      name: 'a-session.kept-1234-token',
    },
    {
      name: '.swept-1234-token',
    },
  ])('is not $name', ({ name }) => {
    assert.deepStrictEqual(readSetAsideName(name), Option.none());
  });
});
