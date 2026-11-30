import type { FetchStub } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';

import { fileSourceOver } from '#tests/helpers/snapshot-file-source.ts';

/**
 * The Commons original the snapshot file tests download.
 */
export const ORIGINAL_URL = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg';

/**
 * The Commons preview the smaller variant downloads.
 */
export const PREVIEW_URL = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/1600px-Photo_1.jpg';

/**
 * A response that redirects to the given location.
 */
export const redirectTo = (location: string) => {
  return new Response(null, {
    headers: {
      location,
    },
    status: 302,
  });
};

/**
 * A JPEG response of the given bytes.
 */
export const jpeg = (bytes: Uint8Array<ArrayBuffer>) => {
  return new Response(bytes, {
    headers: {
      'content-type': 'image/jpeg',
    },
  });
};

/**
 * Fetches the original at the given address through the given `fetch` stub.
 */
export const fetchOriginal = Effect.fnUntraced(function* (fetch: FetchStub, url: string = ORIGINAL_URL) {
  const source = yield* fileSourceOver(fetch.run);

  return yield* source.download({
    url,
    variant: 'original',
  });
});
