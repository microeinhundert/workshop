import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { coverageText, type CoveredRelease, versionLabel } from '#src/shared/model/covered-release.ts';

/**
 * A package with a release.
 */
const RELEASED: CoveredRelease = {
  package: '@acme/widgets',
  version: '1.4.2',
};

/**
 * A package before its first release, as its manifest has it.
 */
const UNRELEASED: CoveredRelease = {
  package: '@acme/widgets',
  version: '0.0.0',
};

describe('The version the docs cover', () => {
  it('is shown as it is, and as unreleased before the first release', () => {
    assert.strictEqual(versionLabel(RELEASED), 'v1.4.2');
    assert.strictEqual(versionLabel(UNRELEASED), 'Unreleased');
  });

  it('is named with its package for agents, who are told where no install can work yet', () => {
    assert.deepStrictEqual(coverageText(RELEASED), Option.some('Covers version 1.4.2 of `@acme/widgets`.'));
    assert.deepStrictEqual(coverageText(UNRELEASED), Option.some('`@acme/widgets` has no release on npm yet. Its install commands work from the first release on.'));
  });

  it('is left out for a project without a package', () => {
    assert.deepStrictEqual(coverageText(undefined), Option.none());
  });
});
