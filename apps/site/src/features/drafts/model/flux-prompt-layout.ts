import { Schema } from 'effect';

import { LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';

/**
 * The layout rows as the JSON line FLUX reads at the end of a prompt: BFL's bounding-box format names the boxes
 * `src_bbox` and `tgt_bbox`.
 */
export const FluxPromptLayoutSchema = Schema.fromJsonString(
  Schema.Array(
    LayoutRowSchema.pipe(
      Schema.encodeKeys({
        srcBbox: 'src_bbox',
        tgtBbox: 'tgt_bbox',
      }),
    ),
  ),
);

/**
 * Serializes layout rows into the FLUX prompt layout line, failing when they cannot be represented as JSON.
 */
export const encodeFluxPromptLayout = Schema.encodeResult(FluxPromptLayoutSchema);
