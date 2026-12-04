import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { type CapturedPage, CapturedVisitSchema } from '#src/features/capture/model/captured-page.ts';
import { rebuiltBuilds, requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * A visit of a page of the build with the given hash, `hydrate.js` loaded unless `build` is undefined.
 */
const loadOf = (name: string, build: string | undefined): CapturedPage => {
  return CapturedVisitSchema.make({
    build: Option.fromUndefinedOr(build),
    name,
  });
};

describe('Site rebuild', () => {
  it('finds no rebuild when every page loaded the same build', () => {
    assert.deepStrictEqual(rebuiltBuilds([loadOf('library/home', 'AbCd1234'), loadOf('groups/groups', 'AbCd1234')]), []);
  });

  it('finds a rebuild that changed only the entry, whose file name carries no hash', () => {
    const captured = [loadOf('library/home', 'AbCd1234'), loadOf('groups/groups', 'Wx9Yz012')];

    assert.deepStrictEqual(rebuiltBuilds(captured), ['hydrate.js?v=AbCd1234: library/home', 'hydrate.js?v=Wx9Yz012: groups/groups']);
  });

  it('finds a rebuild that renamed the chunks, naming every page of each build', () => {
    const captured = [loadOf('library/home', 'AbCd1234'), loadOf('library/viewer', 'AbCd1234'), loadOf('groups/groups', 'Wx9Yz012')];

    assert.deepStrictEqual(rebuiltBuilds(captured), ['hydrate.js?v=AbCd1234: library/home, library/viewer', 'hydrate.js?v=Wx9Yz012: groups/groups']);
  });

  it('says nothing of the build of a page that loaded no entry', () => {
    assert.deepStrictEqual(rebuiltBuilds([loadOf('library/home', 'AbCd1234'), loadOf('groups/groups', undefined)]), []);
  });

  it.effect('fails saying the Site was rebuilt and not to edit it, naming both builds', () => {
    return Effect.gen(function* () {
      const message = yield* toolFailureMessage(requireNoRebuild([loadOf('library/home', 'AbCd1234'), loadOf('groups/groups', 'Wx9Yz012')]));

      assert.include(message, 'The Site was rebuilt while the capture ran');
      assert.include(message, 'Do not edit the Site while `capture` or `verify` run');
      assert.include(message, 'hydrate.js?v=AbCd1234');
      assert.include(message, 'hydrate.js?v=Wx9Yz012');
    });
  });

  it.effect('succeeds when nothing was rebuilt', () => {
    return requireNoRebuild([loadOf('library/home', 'AbCd1234')]);
  });
});
