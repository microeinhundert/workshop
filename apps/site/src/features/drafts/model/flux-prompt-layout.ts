import { Schema, Struct } from 'effect';

import { LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';

/**
 * The layout rows as the JSON line FLUX reads at the end of a prompt: BFL's bounding-box format names the boxes
 * `src_bbox` and `tgt_bbox`. The face box is Studio's own measurement for masking the scene and is left out.
 */
export const FluxPromptLayoutSchema = Schema.fromJsonString(
  Schema.Array(
    LayoutRowSchema.mapFields(Struct.omit(['faceBbox'])).pipe(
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
