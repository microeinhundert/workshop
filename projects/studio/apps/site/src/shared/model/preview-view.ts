import { Schema } from 'effect';

/**
 * The views a preview is rendered for.
 */
export const PreviewViewSchema = Schema.Literals(['detail', 'tile']);

/**
 * A view a preview is rendered for.
 */
export type PreviewView = typeof PreviewViewSchema.Type;
