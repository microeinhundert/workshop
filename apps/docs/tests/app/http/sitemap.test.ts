import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { loader } from '#src/app/http/sitemap.ts';

describe('The sitemap route', () => {
  it.effect('lists the landing page and every docs page by its absolute URL, as XML', () => {
    return Effect.gen(function* () {
      const response = loader();

      const text = yield* Effect.promise(() => {
        return response.text();
      });

      assert.include(response.headers.get('content-type'), 'application/xml');
      assert.include(text, '<loc>https://microeinhundert.github.io/flux-person-compose-studio/</loc>');
      assert.include(text, '<loc>https://microeinhundert.github.io/flux-person-compose-studio/docs/getting-started/quick-start</loc>');
    });
  });
});
