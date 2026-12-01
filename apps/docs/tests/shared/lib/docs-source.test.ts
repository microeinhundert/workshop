import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { docsSource } from '#src/shared/lib/docs-source.ts';

describe('docsSource', () => {
  it('serves every page of content/docs under the docs route, an index file at its folder, the generated reference among them', () => {
    const urls = Array.map(docsSource.getPages(), (page) => {
      return page.url;
    });

    assert.includeMembers(urls, ['/docs', '/docs/reference/cli', '/docs/reference/configuration', '/docs/reference/protocol', '/docs/reference/policies', '/docs/reference/presets']);
  });
});
