import { assert, describe, it } from '@effect/vitest';
import { sitemapLoader } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

describe('The sitemap route', () => {
  it.effect('lists the landing page and every docs page by its absolute URL, as XML', () => {
    return Effect.gen(function* () {
      const response = sitemapLoader();

      const text = yield* Effect.promise(() => {
        return response.text();
      });

      assert.include(response.headers.get('content-type'), 'application/xml');
      assert.include(text, `<loc>${SITE_URL}</loc>`);
      assert.include(text, `<loc>${SITE_URL}docs/getting-started/quick-start</loc>`);
    });
  });
});
