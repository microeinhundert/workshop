import { Schema } from 'effect';

/**
 * The storage key a rendered preview is cached under below its generation's preview prefix: the preview version, the
 * view and the width, as in `v1/detail-1024`.
 */
export const PreviewKeySchema = Schema.String.pipe(Schema.brand('PreviewKey'));

/**
 * The storage key a rendered preview is cached under below its generation's preview prefix.
 */
export type PreviewKey = typeof PreviewKeySchema.Type;
