import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { type NodeLoading, retiredChunkLoading } from '#src/app/bundle-resolution.ts';

/**
 * The bundle's folder, as the bin names it: the real path of `dist/`, ending in a slash.
 */
const BUNDLE = 'file:///work/repository/node_modules/@microeinhundert/harness-kit/dist/';

/**
 * The folder of retired chunks beside {@link BUNDLE}.
 */
const RETIRED = 'file:///work/repository/node_modules/@microeinhundert/harness-kit/dist.retired/';

/**
 * Node's own loading over the given files, by URL: it loads a file that is there and fails as Node does for any other.
 */
const nodeLoading = (files: readonly string[]): NodeLoading => {
  return (url) => {
    if (!Array.contains(files, url)) {
      throw new Error(`ENOENT: no such file or directory, open '${url}'`);
    }

    return {
      format: 'module',
      source: `loaded from ${url}`,
    };
  };
};

/**
 * How the load hook loads the module at the given URL, where Node's own loading finds the given files.
 */
const loadedFrom = (url: string, files: readonly string[]) => {
  return retiredChunkLoading(BUNDLE)(
    url,
    {
      conditions: ['node', 'import'],
      format: 'module',
      importAttributes: {},
    },
    nodeLoading(files),
  );
};

describe('retiredChunkLoading', () => {
  it('loads a chunk that is in the bundle from the bundle', () => {
    assert.deepStrictEqual(loadedFrom(`${BUNDLE}Latch-CjM_Ktpj.mjs`, [`${BUNDLE}Latch-CjM_Ktpj.mjs`, `${RETIRED}Latch-CjM_Ktpj.mjs`]), {
      format: 'module',
      source: `loaded from ${BUNDLE}Latch-CjM_Ktpj.mjs`,
    });
  });

  it('loads a chunk a rebuild took out of the bundle from the retired chunks beside it', () => {
    assert.deepStrictEqual(loadedFrom(`${BUNDLE}shell-writes-Cd5JRfRk.mjs`, [`${RETIRED}shell-writes-Cd5JRfRk.mjs`]), {
      format: 'module',
      source: `loaded from ${RETIRED}shell-writes-Cd5JRfRk.mjs`,
    });
  });

  it("fails with Node's error for the bundle's file where neither folder holds the chunk", () => {
    assert.throws(() => {
      loadedFrom(`${BUNDLE}shell-writes-Cd5JRfRk.mjs`, []);
    }, `open '${BUNDLE}shell-writes-Cd5JRfRk.mjs'`);
  });

  it.each([
    {
      name: 'a module outside the bundle',
      retiredCopy: `${RETIRED}harness.config.ts`,
      url: 'file:///work/repository/harness.config.ts',
    },
    {
      name: 'a file of the bundle that is no chunk',
      retiredCopy: `${RETIRED}reference.json`,
      url: `${BUNDLE}reference.json`,
    },
  ])("fails with Node's error for $name, whatever the retired chunks hold", ({ retiredCopy, url }) => {
    assert.throws(() => {
      loadedFrom(url, [retiredCopy]);
    }, `open '${url}'`);
  });
});
