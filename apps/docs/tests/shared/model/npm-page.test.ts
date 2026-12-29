import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { npmPageUrl } from '#src/shared/model/npm-page.ts';

describe('npmPageUrl', () => {
  it('is the page of the package, whichever version the docs cover', () => {
    const url = npmPageUrl({
      package: '@acme/widgets',
      version: '1.4.2',
    });

    assert.deepStrictEqual(url, Option.some('https://www.npmjs.com/package/@acme/widgets'));
  });

  it('is none before the first release, when npm has no page yet, and without a package', () => {
    const unreleased = npmPageUrl({
      package: '@acme/widgets',
      version: '0.0.0',
    });

    assert.deepStrictEqual(unreleased, Option.none());
    assert.deepStrictEqual(npmPageUrl(undefined), Option.none());
  });
});
