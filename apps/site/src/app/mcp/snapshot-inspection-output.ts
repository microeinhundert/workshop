import { Array, Schema, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { type SnapshotPreview, SnapshotPreviewSummarySchema } from '#src/features/snapshots/model/snapshot-preview.ts';

/**
 * The preview metadata of each snapshot and its typed image block, preserved by clients that expose only
 * structuredContent to code.
 */
export const SnapshotInspectionOutputSchema = Schema.Struct({
  previews: Schema.Array(
    SnapshotPreviewSummarySchema.mapFields(
      Struct.assign({
        image: McpSchema.ImageContent,
      }),
    ),
  ),
});

/**
 * Makes each preview's image available in the code-facing result as well as in native MCP content, without putting pixels
 * in text.
 */
export const snapshotInspectionOutput = (inspected: { readonly previews: readonly SnapshotPreview[] }) => {
  return {
    previews: Array.map(inspected.previews, (preview) => {
      return {
        ...Struct.omit(preview, ['data']),
        image: McpSchema.ImageContent.make({
          data: preview.data,
          mimeType: preview.mime,
        }),
      };
    }),
  };
};
