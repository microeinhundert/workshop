import { Context } from 'effect';

import type { AttachmentFileInput, ImageBytes } from '@/shared/model/images';
import type { Operation } from '@/shared/model/operation';

export interface ChatImages {
  readonly download: (file: AttachmentFileInput) => Operation<ImageBytes>;
}

export class Attachments extends Context.Service<Attachments, ChatImages>()('flux-person-compose-studio/shared/model/chat-images/Attachments') {}
