import { Array, Record } from 'effect';
import { McpSchema } from 'effect/ai';

import type { DraftReadSchema } from '#src/features/drafts/model/draft-views.ts';
import type { InspectionImageSchema } from '#src/features/results/model/inspection-image.ts';
import type { SnapshotPreview } from '#src/features/snapshots/model/snapshot-preview.ts';

/**
 * A resource link to the private page of a generation group.
 */
export const groupLink = (group: { readonly viewUrl: string }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open this private generation group to preview and download each original image.',
      mimeType: 'text/html',
      name: 'flux-generation-group',
      uri: group.viewUrl,
    }),
  ];
};

/**
 * A resource link to the private detail page of a finished result.
 */
export const resultLink = (stored: {
  readonly result: {
    readonly viewUrl: string;
  };
}) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open the private Studio detail page to preview and download the completed image.',
      mimeType: 'text/html',
      name: 'flux-composition',
      uri: stored.result.viewUrl,
    }),
  ];
};

/**
 * Inline image content for a read draft, so the model can see the saved references.
 */
export const referenceImages = (draft: typeof DraftReadSchema.Type) => {
  return Record.collect(draft.images, (_slot, image) => {
    return McpSchema.ImageContent.make({
      data: image.data,
      mimeType: image.mime,
    });
  });
};

/**
 * Inline image content for the previews of inspected snapshots, in the order they were asked for, so the model can judge
 * them.
 */
export const snapshotImages = (inspected: { readonly previews: readonly SnapshotPreview[] }) => {
  return Array.map(inspected.previews, (preview) => {
    return McpSchema.ImageContent.make({
      data: preview.data,
      mimeType: preview.mime,
    });
  });
};

/**
 * Actual pixels of a generated image, delivered to the model without embedding bytes in text.
 */
export const inspectionImage = (image: typeof InspectionImageSchema.Type) => {
  return [
    McpSchema.ImageContent.make({
      data: image.data,
      mimeType: image.mime,
    }),
  ];
};
