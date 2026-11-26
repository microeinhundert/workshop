import { getEventListeners } from 'node:events';

import { assert, describe, it } from '@effect/vitest';
import { Function, MutableRef } from 'effect';
import { Atom } from 'effect/reactivity';

import { type ComponentHandle, useAtom } from '#src/lib/component-atoms.ts';

/**
 * Atoms the component's props can select by name.
 */
const NAMED = {
  first: Atom.make('first'),
  second: Atom.make('second'),
};

/**
 * Props of the component under test: the name of the atom it shows.
 */
interface SelectingProps {
  readonly name: keyof typeof NAMED;
}

/**
 * The handle of a component that runs its queued tasks at once and is removed when the controller aborts.
 */
const immediateHandle = (removal: AbortController, name: MutableRef.MutableRef<SelectingProps['name']>): ComponentHandle<SelectingProps> => {
  return {
    get props() {
      return {
        name: MutableRef.get(name),
      };
    },
    queueTask: (task) => {
      task(removal.signal);
    },
    signal: removal.signal,
    update: () => {
      return Promise.resolve(removal.signal);
    },
  };
};

describe('Component atoms on removal', () => {
  it('listens for the removal once, however often the atom changes', () => {
    const removal = new AbortController();
    const name = MutableRef.make<SelectingProps['name']>('first');

    const read = useAtom(immediateHandle(removal, name), {
      atom: (props) => {
        return NAMED[props.name];
      },
      initial: Function.constant('initial'),
    });

    read();

    MutableRef.set(name, 'second');
    read();

    assert.lengthOf(getEventListeners(removal.signal, 'abort'), 1);
    removal.abort();
  });
});
