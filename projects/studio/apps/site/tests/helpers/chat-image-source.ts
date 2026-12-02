import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { Effect } from 'effect';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';

/**
 * A chat image source whose HTTP client sends every request through the given `fetch` stub and whose codec permit is
 * fresh, built in the calling test's scope.
 */
export const chatImageSourceOver = Effect.fnUntraced(function* (fetch: Parameters<typeof stubClient>[0]) {
  const client = yield* stubClient(fetch);
  const permit = yield* CodecPermit.make;

  return new ChatImageSource(client, permit);
});
