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
    assert.strictEqual(contributorStories(folder, '..')[0]?.titlePrefix, expected);
  });

  it('has its stories in its source and beside its configuration, wherever the one that shows them is', () => {
    const way = '../../../packages/buttons';

    assert.deepStrictEqual(contributorStories('/repository/packages/buttons', way), [
      {
        directory: `${way}/.storybook/pages`,
        files: '**/*.stories.tsx',
        titlePrefix: 'Buttons',
      },
      {
        directory: `${way}/src`,
        files: '**/*.stories.tsx',
        titlePrefix: 'Buttons',
      },
    ]);
  });
});
