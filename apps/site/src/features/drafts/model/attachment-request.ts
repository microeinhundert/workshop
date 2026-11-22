import { Effect, Schema } from 'effect';

import { ImageRoleSchema } from '#src/features/drafts/model/image-role.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { AttachmentFileInputSchema } from '#src/shared/model/images.ts';

/**
 * A reference field the caller may omit; it decodes as the empty string, which names no reference.
 */
const OptionalReferenceText = Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed('')));

/**
 * Fields that name the draft and slot an attachment goes to, in the order the published schema requires them.
 */
const TARGET_FIELDS = {
  draftId: DraftIdSchema,
  role: ImageRoleSchema,
};

/**
 * Fields of a named reference attachment, both optional on the wire.
 */
const REFERENCE_FIELDS = {
  purpose: OptionalReferenceText,
  referenceKey: OptionalReferenceText,
};

/**
 * An attach request with the given schema of its chat file: the draft, the role the image fills and, for an optional
 * reference, its key and purpose.
 */
export const attachmentRequest = <File extends Schema.Constraint>(file: File) => {
  return Schema.Struct({
    ...TARGET_FIELDS,
    file,
    ...REFERENCE_FIELDS,
  });
};

/**
 * An attach request as decoded: `file` stays loose and optional so the adapter can report a precise diagnostic for a
 * missing or malformed native file.
 */
export const AttachmentRequestSchema = attachmentRequest(Schema.optionalKey(AttachmentFileInputSchema));

/**
 * An attach request: the draft, the chat file, the role it fills and, for an optional reference, its key and purpose.
 */
export type AttachmentRequest = typeof AttachmentRequestSchema.Type;
