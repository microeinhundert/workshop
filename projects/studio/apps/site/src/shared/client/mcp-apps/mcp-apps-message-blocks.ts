import { Array } from 'effect';
import { Base64 } from 'effect/encoding';

import type { ConversationMessageSchema, MessageBlockSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * A content block of a message.
 */
type MessageBlock = typeof MessageBlockSchema.Type;

/**
 * An image of a message as its content block: its bytes as base64, with its media type.
 */
const imageBlock = ({ data, mime }: (typeof ConversationMessageSchema.Type)['images'][number]): MessageBlock => {
  return {
    data: Base64.encode(data),
    mimeType: mime,
    type: 'image',
  };
};

/**
 * The content blocks of a message: its text, then each of its images when the host takes image blocks.
 */
export const messageBlocks = ({ images, text }: typeof ConversationMessageSchema.Type, takesImages: boolean): readonly MessageBlock[] => {
  const textBlock: MessageBlock = {
    text,
    type: 'text',
  };

  if (!takesImages) {
    return [textBlock];
  }

  return [textBlock, ...Array.map(images, imageBlock)];
};
