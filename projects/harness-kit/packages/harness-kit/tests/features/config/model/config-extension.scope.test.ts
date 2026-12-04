import { assert, describe, it } from '@effect/vitest';

import { scopeLoosenings } from '#src/features/config/model/config-extension.ts';

/**
 * The scope of an entry limited to the kinds `app` and `tool`.
 */
const CENTRAL = {
  projectKind: ['app', 'tool'],
};

describe('Scope loosenings of an extending entry', () => {
  it('names a projectKind the local entry adds or changes, and none for one that is the same in any order or dropped', () => {
    const added = scopeLoosenings({}, CENTRAL);

    const narrowed = scopeLoosenings(CENTRAL, {
      projectKind: 'app',
    });

    const reordered = scopeLoosenings(CENTRAL, {
      projectKind: ['tool', 'app'],
    });

    const dropped = scopeLoosenings(CENTRAL, {});

    assert.deepStrictEqual(added, ['narrows where it runs to project kind app, tool']);
    assert.deepStrictEqual(narrowed, ['narrows where it runs to project kind app']);
    assert.deepStrictEqual([reordered, dropped], [[], []]);
  });

  it('names a stack and a kind together', () => {
    const both = scopeLoosenings(
      {},
      {
        projectKind: 'app',
        stack: 'node',
      },
    );

    assert.deepStrictEqual(both, ['narrows where it runs to stack node and project kind app']);
  });
});
