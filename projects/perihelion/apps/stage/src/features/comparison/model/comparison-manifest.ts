import { Schema } from 'effect';

/**
 * `Saved/Comparison/manifest.json`: the shots set side by side (`frames/<shot>.png`), and the reference frames that
 * have no Unreal capture of the same shot yet.
 */
export const ComparisonManifest = Schema.Struct({
  paired: Schema.Array(Schema.String),
  unpaired: Schema.Array(Schema.String),
});

/**
 * The manifest of a comparison.
 */
export type ComparisonManifest = typeof ComparisonManifest.Type;
