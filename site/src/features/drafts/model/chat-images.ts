import { Context } from 'effect';

import type { AttachmentFileInput, ImageBytes } from '@/shared/model/images';
import type { Operation } from '@/shared/model/operation';

/**
 * Port that downloads an image the user attached in the chat.
 */
export interface ChatImages {
  readonly download: (file: AttachmentFileInput) => Operation<ImageBytes>;
}

/**
 * The chat attachment service the draft use cases depend on.
 */
export class Attachments extends Context.Service<Attachments, ChatImages>()('flux-person-compose-studio/features/drafts/model/chat-images/Attachments') {}
