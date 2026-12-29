import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ReleasedVersion, releasedVersionOf } from '#src/shared/model/released-version.ts';

describe('releasedVersionOf', () => {
  it('takes the version `latest` names, with the commit npm records it was published from', () => {
    assert.deepStrictEqual(
      releasedVersionOf({
        gitHead: '616ca38e87b5532220bbb63192f8fe4f1a25843f',
        version: '1.2.0',
      }),
      ReleasedVersion.cases.Released.make({
        commit: Option.some('616ca38e87b5532220bbb63192f8fe4f1a25843f'),
        version: '1.2.0',
      }),
    );
  });

  it('keeps a release that npm records no commit for, without one', () => {
    assert.deepStrictEqual(
      releasedVersionOf({
        version: '1.2.0',
      }),
      ReleasedVersion.cases.Released.make({
        commit: Option.none(),
        version: '1.2.0',
      }),
    );
  });

  it('takes no prerelease for the released version, even where `latest` names one', () => {
    assert.deepStrictEqual(
      releasedVersionOf({
        gitHead: '616ca38e87b5532220bbb63192f8fe4f1a25843f',
        version: '2.0.0-beta.1',
      }),
      ReleasedVersion.cases.Unreleased.make({}),
    );
  });
});
