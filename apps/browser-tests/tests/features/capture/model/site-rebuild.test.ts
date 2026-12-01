import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { rebuiltChunks, requireNoRebuild } from '#src/features/capture/model/site-rebuild.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * A load of a page that loaded the given scripts and stylesheets.
 */
const loadOf = (name: string, paths: readonly string[]): CapturedPage => {
  return CapturedLoadSchema.make({
    assets: Array.map(paths, (path) => {
      return {
        bytes: 3000,
        gzipBytes: 1000,
        path,
      };
    }),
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
    const captured = [loadOf('library/home', ['/assets/shared-AbCd1234.js', '/assets/studio-ZyXw9876.css']), loadOf('groups/groups', ['/assets/shared-AbCd1234.js', '/assets/group-QwEr5678.js'])];

    assert.deepStrictEqual(rebuiltChunks(captured), []);
  });

  it('finds a chunk loaded under two hashes, by its name, however many pages loaded each', () => {
    const captured = [loadOf('library/home', ['/assets/shared-AbCd1234.js', '/assets/studio-ZyXw9876.css']), loadOf('library/viewer', ['/assets/shared-AbCd1234.js']), loadOf('groups/groups', ['/assets/shared-Wx9Yz012.js', '/assets/studio-ZyXw9876.css'])];

    assert.deepStrictEqual(rebuiltChunks(captured), ['/assets/shared.js: /assets/shared-AbCd1234.js | /assets/shared-Wx9Yz012.js']);
  });

  it('does not take a script and a stylesheet of one name, or two chunks of different names, for one chunk', () => {
    const captured = [loadOf('library/home', ['/assets/studio-AbCd1234.js', '/assets/studio-ZyXw9876.css', '/assets/group-QwEr5678.js'])];

    assert.deepStrictEqual(rebuiltChunks(captured), []);
  });

  it('does not take several chunks of one name that every page loads together for a rebuild', () => {
    const shared = ['/assets/shared-D8CKAVSu.js', '/assets/shared-DK3Fl9T5.js', '/assets/shared-La4pnNIA.js'];

    const captured = [loadOf('library/home', shared), loadOf('groups/groups', Array.reverse(shared))];

    assert.deepStrictEqual(rebuiltChunks(captured), []);
  });

  it('finds a rebuild that renamed one of several chunks of one name', () => {
    const captured = [loadOf('library/home', ['/assets/shared-D8CKAVSu.js', '/assets/shared-La4pnNIA.js']), loadOf('groups/groups', ['/assets/shared-D8CKAVSu.js', '/assets/shared-Wx9Yz012.js'])];

    assert.deepStrictEqual(rebuiltChunks(captured), ['/assets/shared.js: /assets/shared-D8CKAVSu.js, /assets/shared-La4pnNIA.js | /assets/shared-D8CKAVSu.js, /assets/shared-Wx9Yz012.js']);
  });

  it('ignores files without a hash', () => {
    const captured = [loadOf('library/home', ['/assets/studio.js']), loadOf('groups/groups', ['/assets/studio.js'])];

    assert.deepStrictEqual(rebuiltChunks(captured), []);
  });

  it.effect('fails saying the Site was rebuilt and not to edit it, naming the chunk', () => {
    return Effect.gen(function* () {
      const message = yield* toolFailureMessage(requireNoRebuild([loadOf('library/home', ['/assets/shared-AbCd1234.js']), loadOf('groups/groups', ['/assets/shared-Wx9Yz012.js'])]));

      assert.include(message, 'The Site was rebuilt while the capture ran');
      assert.include(message, 'Do not edit the Site while `capture` or `verify` run');
      assert.include(message, '/assets/shared.js');
    });
  });

  it.effect('succeeds when nothing was rebuilt', () => {
    return requireNoRebuild([loadOf('library/home', ['/assets/shared-AbCd1234.js'])]);
  });
});
