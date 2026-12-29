import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Struct } from 'effect';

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

  it('takes no commit that is not a full commit id, which a branch or an option would be', () => {
    const commits = Array.map(['main', '--upload-pack=touch', '616ca38'], (gitHead) => {
      const answer = releasedVersionOf({
        gitHead,
        version: '1.2.0',
      });

      return pipe(answer, Option.liftPredicate(ReleasedVersion.guards.Released), Option.flatMap(Struct.get('commit')));
    });

    assert.deepStrictEqual(commits, [Option.none(), Option.none(), Option.none()]);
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
