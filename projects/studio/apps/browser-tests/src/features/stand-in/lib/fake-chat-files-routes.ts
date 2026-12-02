import { Effect, Layer } from 'effect';
import { HttpRouter } from 'effect/http';

import { cannedImageResponse } from '#src/features/stand-in/lib/canned-image.ts';

/**
 * Path prefix the stand-in serves chat attachments under; redirected attachment downloads arrive below it.
 */
export const CHAT_FILES_PREFIX = '/chat-files';

/**
 * ChatGPT's attachment downloads, answered locally: every file is the canned image.
 */
export const fakeChatFilesRoutes = Layer.unwrap(
  Effect.map(cannedImageResponse, (response) => {
    return HttpRouter.add('GET', `${CHAT_FILES_PREFIX}/*`, response);
  }),
);
