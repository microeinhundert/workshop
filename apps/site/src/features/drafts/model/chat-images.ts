import { Context } from 'effect';

import type { AttachmentFileInput, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that downloads an image the user attached in the chat.
 */
export interface ChatImages {
  readonly download: (file: AttachmentFileInput) => Operation<ImageBytes>;
}

/**
 * The chat attachment service the draft use cases depend on.
 */
export class Attachments extends Context.Service<Attachments, ChatImages>()('@studio/site/features/drafts/model/chat-images/Attachments') {}
