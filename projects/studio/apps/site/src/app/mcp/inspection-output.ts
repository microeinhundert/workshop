import { Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { type InspectionImageSchema, InspectionSummarySchema } from '#src/features/results/model/inspection-image.ts';

/**
 * Inspection metadata and a typed image block preserved by clients that expose only structuredContent to code.
 */
export const InspectionOutputSchema = InspectionSummarySchema.mapFields(
  Struct.assign({
    image: McpSchema.ImageContent,
  }),
);

/**
 * Makes the image available in the code-facing result as well as native MCP content, without putting pixels in text.
 */
export const inspectionOutput = (preview: typeof InspectionImageSchema.Type) => {
  return {
    ...Struct.omit(preview, ['data']),
    image: McpSchema.ImageContent.make({
      data: preview.data,
      mimeType: preview.mime,
    }),
  };
};
