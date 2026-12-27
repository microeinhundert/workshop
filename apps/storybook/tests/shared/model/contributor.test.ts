import { assert, describe, it } from '@effect/vitest';

import { contributorStories } from '#src/shared/model/contributor.ts';

describe('A contributor', () => {
  it.each([
    {
      expected: 'Solar sail/Remote control',
      folder: '/repository/projects/solar-sail/apps/remote-control',
      title: 'names a project’s workspace after both',
    },
    {
      expected: 'Buttons',
      folder: '/repository/packages/buttons',
      title: 'names a shared workspace after itself',
    },
  ])('$title', ({ expected, folder }) => {
    assert.strictEqual(contributorStories(folder, '../src').titlePrefix, expected);
  });

  it('has its stories in its source, wherever the configuration that shows them is', () => {
    assert.deepStrictEqual(contributorStories('/repository/packages/buttons', '../../../packages/buttons/src'), {
      directory: '../../../packages/buttons/src',
      files: '**/*.stories.tsx',
      titlePrefix: 'Buttons',
    });
  });
});
