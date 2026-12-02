import { Context } from 'effect';

import type { ImageSource } from '#src/features/drafts/model/attachment-request.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that downloads an image ChatGPT hands to Studio: a file the user attached in the chat or a public web image.
 */
export interface ChatImages {
  readonly download: (source: ImageSource) => Operation<ImageBytes>;
}

/**
 * The chat attachment service the draft use cases depend on.
 */
export class Attachments extends Context.Service<Attachments, ChatImages>()('@microeinhundert/studio-site/features/drafts/model/chat-images/Attachments') {}
