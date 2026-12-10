import { assert, describe, it } from '@effect/vitest';
import { pngSize } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, Option } from 'effect';

import { loader } from '#src/app/http/social-card.ts';

describe('The social card route', () => {
  it.effect('serves the card a link preview shows as a 1200 by 630 PNG', () => {
    return Effect.gen(function* () {
      const response = yield* Effect.promise(loader);

      const bytes = yield* Effect.promise(() => {
        return response.arrayBuffer();
      });

      assert.strictEqual(response.status, 200);
      assert.strictEqual(response.headers.get('content-type'), 'image/png');
      assert.deepStrictEqual(
        pngSize(new Uint8Array(bytes)),
        Option.some({
          height: 630,
          width: 1200,
        }),
      );
    });
  });
});
