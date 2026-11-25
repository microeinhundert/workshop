import { Function, Option, pipe, Schema, String, Struct } from 'effect';

import { LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';

/**
 * One layout row as a prompt carries it: every field of a draft's row except the face box, which is Studio's own
 * measurement for masking the scene.
 */
export const PromptLayoutRowSchema = LayoutRowSchema.mapFields(Struct.omit(['faceBbox']));

/**
 * One layout row as a prompt carries it.
 */
export type PromptLayoutRow = typeof PromptLayoutRowSchema.Type;

/**
 * The layout rows as the JSON line FLUX reads at the end of a prompt: BFL's bounding-box format names the boxes
 * `src_bbox` and `tgt_bbox`.
 */
export const FluxPromptLayoutSchema = Schema.fromJsonString(
  Schema.Array(
    PromptLayoutRowSchema.pipe(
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

/**
 * Reads a FLUX prompt layout line back into its rows, or none when the text is not one.
 */
const decodeFluxPromptLayout = Schema.decodeOption(FluxPromptLayoutSchema);

/**
 * Matches the layout line that ends a prompt: a JSON array of row objects on the prompt's last line, with the
 * whitespace that separates it from the text before it.
 */
const LAYOUT_LINE_PATTERN = /\s*\[\{[^\n]*\}\]\s*$/u;

/**
 * A prompt split into the text before its layout line and the rows that line carries.
 */
export interface PromptWithLayout {
  readonly layout: readonly PromptLayoutRow[];
  readonly text: string;
}

/**
 * The prompt whose last line carries the given layout line, split into its text and its rows, or none when the line
 * is no layout.
 */
const splitAt = (prompt: string, layoutLine: string): Option.Option<PromptWithLayout> => {
  return Option.map(decodeFluxPromptLayout(String.trim(layoutLine)), (layout) => {
    return {
      layout,
      text: String.takeLeft(String.length(prompt) - String.length(layoutLine))(prompt),
    };
  });
};

/**
 * Splits a prompt into its text and the layout rows FLUX reads on its last line. A prompt without a layout line keeps
 * its whole text and has no rows.
 */
export const splitPromptLayout = (prompt: string): PromptWithLayout => {
  return pipe(
    prompt,
    String.match(LAYOUT_LINE_PATTERN),
    Option.flatMap(([layoutLine]) => {
      return splitAt(prompt, layoutLine);
    }),
    Option.getOrElse(
      Function.constant({
        layout: [],
        text: prompt,
      }),
    ),
  );
};
