import { Schema } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * Who asked for an edit of a completed version: an automatic Walk through and verify correction, or the user.
 */
export const EditPurposeSchema = Schema.Literals(['correction', 'user_edit']);

/**
 * Who asked for an edit of a completed version.
 */
export type EditPurpose = typeof EditPurposeSchema.Type;

/**
 * An automatic correction draft: the requested output whose shared verification budget its submission spends, the
 * group for a group member and the generation itself otherwise.
 */
export const CorrectionSchema = Schema.Struct({
  root: GenerationRefSchema,
});

/**
 * An automatic correction draft and the requested output whose budget it spends.
 */
export type Correction = typeof CorrectionSchema.Type;
