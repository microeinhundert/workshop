import { assert, describe, it } from '@effect/vitest';

import { npmLinks } from '#src/shared/ui/npm-links.tsx';

describe('The link to npm beside the GitHub link', () => {
  it('leads to the package, which its accessible name says', () => {
    const [link] = npmLinks({
      package: '@acme/widgets',
      version: '1.4.2',
    });

    assert.include(link, {
      label: '@acme/widgets on npm',
      type: 'icon',
      url: 'https://www.npmjs.com/package/@acme/widgets',
    });
  });

  it('is left out before the first release and for a project without a package', () => {
    assert.deepStrictEqual(
      npmLinks({
        package: '@acme/widgets',
        version: '0.0.0',
      }),
      [],
    );
    assert.deepStrictEqual(npmLinks(undefined), []);
  });
});
