import { createRequire } from 'node:module';

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

/**
 * The parts take components from `react-aria-components` and hooks from the two packages it is made of, whose versions
 * it pins. Where the Launcher asks for others, npm installs both, and the components and the hooks no longer know of
 * each other.
 */
describe('the library the parts are built on', () => {
  it.effect('has one copy of its behaviour, for the components and for the hooks', () => {
    return Effect.gen(function* () {
      const component = yield* Effect.promise(() => {
        return import('react-aria-components/I18nProvider');
      });

      const hook = yield* Effect.promise(() => {
        return import('react-aria/I18nProvider');
      });

      assert.strictEqual(component.I18nProvider, hook.I18nProvider);
    });
  });

  it.effect('has one copy of its state, for the components and for the hooks', () => {
    return Effect.gen(function* () {
      const component = yield* Effect.promise(() => {
        return import('react-aria-components/useListData');
      });

      const hook = yield* Effect.promise(() => {
        return import('react-stately/useListData');
      });

      assert.strictEqual(component.useListData, hook.useListData);
    });
  });

  it('has the same copy of its state where its behaviour asks for it', () => {
    const fromHere = createRequire(import.meta.url);
    const fromBehaviour = createRequire(fromHere.resolve('react-aria/package.json'));

    assert.strictEqual(fromBehaviour.resolve('react-stately/package.json'), fromHere.resolve('react-stately/package.json'));
  });
});
