import { Struct } from 'effect';

import { LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';

/**
 * One layout row as a generation's request sent it: every field of a draft's row except the face box, which is
 * Studio's own measurement for masking the scene.
 */
export const SubmittedLayoutRowSchema = LayoutRowSchema.mapFields(Struct.omit(['faceBbox']));

/**
 * One layout row as a generation's request sent it.
 */
export type SubmittedLayoutRow = typeof SubmittedLayoutRowSchema.Type;
