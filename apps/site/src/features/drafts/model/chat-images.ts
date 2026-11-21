import type { AttachmentFileInput, ImageBytes } from '@studio/shared/model/images.ts';
import type { Operation } from '@studio/shared/model/operation.ts';
import { Context } from 'effect';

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
