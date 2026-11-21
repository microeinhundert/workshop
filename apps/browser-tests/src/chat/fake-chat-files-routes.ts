import { Effect, Layer } from 'effect';
import { HttpRouter, HttpServerResponse } from 'effect/http';

import { cannedImage } from '#src/bfl/canned-image.ts';

/**
 * Path prefix the stand-in serves chat attachments under; redirected attachment downloads arrive below it.
 */
export const CHAT_FILES_PREFIX = '/chat-files';

/**
 * ChatGPT's attachment downloads, answered locally: every file is the canned image.
 */
export const fakeChatFilesRoutes = Layer.unwrap(
  Effect.map(cannedImage, (image) => {
    return HttpRouter.add('GET', `${CHAT_FILES_PREFIX}/*`, HttpServerResponse.uint8Array(image, { contentType: 'image/png' }));
  }),
);
