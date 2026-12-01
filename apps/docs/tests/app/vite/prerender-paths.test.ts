import { assert, describe, it } from '@effect/vitest';

import { prerenderPaths } from '#src/app/vite/prerender-paths.ts';

describe('prerenderPaths', () => {
  it('prerenders the routes without parameters and one docs page per MDX file, an index file at its folder', () => {
    const paths = prerenderPaths(['/', '/api/search'], ['index.mdx', 'guides/installing.mdx', 'guides/index.mdx']);

    assert.deepStrictEqual(paths, ['/', '/api/search', '/docs', '/docs/guides/installing', '/docs/guides']);
  });
});
