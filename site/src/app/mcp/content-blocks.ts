import { Record } from 'effect';
import { McpSchema } from 'effect/ai';

import type { DraftReadSchema } from '@/features/drafts/model/draft-views';

/**
 * A resource link to the private page of a generation group.
 */
export const groupLink = (group: { readonly view_url: string }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open this private generation group to preview and download each original image.',
      mimeType: 'text/html',
      name: 'flux-generation-group',
      uri: group.view_url,
    }),
  ];
};

/**
 * A resource link to the private detail page of a finished result.
 */
export const resultLink = (stored: { readonly result: { readonly view_url: string } }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open the private Studio detail page to preview and download the completed image.',
      mimeType: 'text/html',
      name: 'flux-composition',
      uri: stored.result.view_url,
    }),
  ];
};

/**
 * Inline image content for a read draft, so the model can see the saved references.
 */
export const referenceImages = (draft: typeof DraftReadSchema.Type) => {
  return Record.collect(draft.images, (_slot, image) => {
    return McpSchema.ImageContent.make({ data: image.data, mimeType: image.mime });
  });
};
