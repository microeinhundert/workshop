import { Effect, Predicate, Schema } from 'effect';

import { ImageRoleSchema } from '#src/features/drafts/model/image-role.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { AttachmentFileInputSchema } from '#src/shared/model/images.ts';

/**
 * Longest public image URL an attach request may name.
 */
const MAX_IMAGE_URL_LENGTH = 2048;

/**
 * A public web image URL as an attach request names it; the adapter checks which URLs it may fetch.
 */
const ImageUrlSchema = Schema.NonEmptyString.check(Schema.isMaxLength(MAX_IMAGE_URL_LENGTH));

/**
 * The purpose of a named reference, which the caller may omit; it decodes as the empty string, which names no purpose.
 */
const OptionalPurpose = Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed('')));

/**
 * Fields that name the draft and slot an attachment goes to, in the order the published schema requires them.
 */
const TARGET_FIELDS = {
  draftId: DraftIdSchema,
  role: ImageRoleSchema,
};

/**
 * Fields of a named reference attachment, both optional on the wire: a request for a primary image leaves out the
 * key, and a key it names is decoded into a reference key.
 */
const REFERENCE_FIELDS = {
  purpose: OptionalPurpose,
  referenceKey: Schema.optionalKey(ReferenceKeySchema),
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
export const AttachmentRequestSchema = AttachmentFileInputSchema.pipe(Schema.optionalKey, attachmentRequest);

/**
 * An attach request: the draft, the chat file, the role it fills and, for an optional reference, its key and purpose.
 */
export type AttachmentRequest = typeof AttachmentRequestSchema.Type;

/**
 * An attach request for an image on the public web: the draft, the image URL, the role it fills and, for an optional
 * reference, its key and purpose.
 */
export const WebAttachmentRequestSchema = Schema.Struct({
  ...TARGET_FIELDS,
  imageUrl: ImageUrlSchema,
  ...REFERENCE_FIELDS,
});

/**
 * An attach request for an image on the public web.
 */
export type WebAttachmentRequest = typeof WebAttachmentRequestSchema.Type;

/**
 * Where an attached image comes from: a native chat file or a public web image URL.
 */
export type ImageSource = Pick<AttachmentRequest, 'file'> | Pick<WebAttachmentRequest, 'imageUrl'>;

/**
 * Whether an image comes from a public web image URL rather than a native chat file.
 */
export const isWebImage = (source: ImageSource): source is Pick<WebAttachmentRequest, 'imageUrl'> => {
  return Predicate.hasProperty(source, 'imageUrl');
};
