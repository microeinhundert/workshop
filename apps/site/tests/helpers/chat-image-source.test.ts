import { assert, describe, it } from '@effect/vitest';
import { createRequests, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect } from 'effect';

import { chatImageSourceOver } from '#tests/helpers/chat-image-source.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';

describe('the chat image source over a fetch stub', () => {
  it.effect('sends the source downloads through the given fetch stub', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(png());
      });

      const source = yield* chatImageSourceOver(fetch.run);

      yield* source.download({
        file: imageFile(),
      });

      assert.lengthOf(createRequests(fetch)('files.oaiusercontent.com/scene.png'), 1);
    });
  });
});
