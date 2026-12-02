import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { rebuiltBuilds, requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The scripts and stylesheet every page of a build loads.
 */
const COMMON = ['/assets/hydrate.js', '/assets/shared-D8CKAVSu.js', '/assets/studio-ZyXw9876.css'];

/**
 * A load of a page of the build with the given hash that loaded the given scripts and stylesheets, `hydrate.js` among
 * them unless `build` is none.
 */
const loadOf = (name: string, build: string | undefined, paths: readonly string[] = COMMON): CapturedPage => {
  return CapturedLoadSchema.make({
    assets: Array.map(paths, (path) => {
      return {
        bytes: 3000,
        gzipBytes: 1000,
        path,
      };
    }),
    build: Option.fromUndefinedOr(build),
    name,
    path: '/',
    vitals: {
      cls: 0,
      fcp: 1,
      lcp: 1,
      tbt: 0,
      ttfb: 1,
    },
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

  it('does not take a page that loaded a lazy chunk the others did not for a rebuild', () => {
    const captured = [loadOf('library/home', 'AbCd1234'), loadOf('groups/groups', 'AbCd1234', [...COMMON, '/assets/group-QwEr5678.js'])];

    assert.deepStrictEqual(rebuiltBuilds(captured), []);
  });

  it('finds a rebuild that renamed the chunks, naming every page of each build', () => {
    const captured = [loadOf('library/home', 'AbCd1234'), loadOf('library/viewer', 'AbCd1234'), loadOf('groups/groups', 'Wx9Yz012', ['/assets/hydrate.js', '/assets/shared-La4pnNIA.js', '/assets/studio-Ab12Cd34.css'])];

    assert.deepStrictEqual(rebuiltBuilds(captured), ['hydrate.js?v=AbCd1234: library/home, library/viewer', 'hydrate.js?v=Wx9Yz012: groups/groups']);
  });

  it('says nothing of the build of a page that loaded no entry', () => {
    assert.deepStrictEqual(rebuiltBuilds([loadOf('library/home', 'AbCd1234'), loadOf('groups/groups', undefined, [])]), []);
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
