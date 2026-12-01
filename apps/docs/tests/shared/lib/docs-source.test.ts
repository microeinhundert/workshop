import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { docsSource } from '#src/shared/lib/docs-source.ts';

describe('docsSource', () => {
  it('serves every MDX page of content/docs under the docs route, an index file at its folder', () => {
    const urls = Array.map(docsSource.getPages(), (page) => {
      return page.url;
    });

    assert.deepStrictEqual(urls, ['/docs']);
  });
});
