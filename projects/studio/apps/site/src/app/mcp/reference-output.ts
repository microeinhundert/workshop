import { Record, Schema, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { type DraftReadSchema, DraftReadSummarySchema } from '#src/features/drafts/model/draft-views.ts';

/**
 * Saved reference metadata and typed image blocks, keyed by the same slots, for code-mode clients.
 */
export const ReferenceOutputSchema = DraftReadSummarySchema.mapFields(
  Struct.assign({
    imageContents: Schema.Record(Schema.String, McpSchema.ImageContent),
  }),
);

/**
 * Preserves reference pixels across structured-only projections without putting them in textual summaries.
 */
export const referenceOutput = (draft: typeof DraftReadSchema.Type) => {
  return {
    ...draft,
    imageContents: Record.map(draft.images, (image) => {
      return McpSchema.ImageContent.make({
        data: image.data,
        mimeType: image.mime,
      });
    }),
  };
};
