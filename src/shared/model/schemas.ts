import { Schema } from 'effect';

import { IdentifierSchema } from '@/shared/model/identity';

/**
 * Roles an uploaded image can take on a draft.
 */
export const ImageRoleSchema = Schema.Literals(['scene', 'person', 'reference']);

/**
 * Roles an uploaded image can take on a draft.
 */
export type ImageRole = typeof ImageRoleSchema.Type;

/**
 * Free-form choices a user made while composing, keyed by option name.
 */
export const ChoicesSchema = Schema.JsonObject;

/**
 * Free-form choices a user made while composing, keyed by option name.
 */
export type Choices = typeof ChoicesSchema.Type;

/**
 * Reference to the generation a composition was derived from.
 */
export const ParentSchema = Schema.Struct({
  draft_id: IdentifierSchema,
  request_id: IdentifierSchema,
});

/**
 * Reference to the generation a composition was derived from.
 */
export type ParentRef = typeof ParentSchema.Type;

/**
 * Reference to a stored image with its optional size and role metadata.
 */
export const ImageReferenceSchema = Schema.Struct({
  height: Schema.optional(Schema.Number),
  id: Schema.String,
  key: Schema.optional(Schema.String),
  mime: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
  size_bytes: Schema.optional(Schema.Number),
  width: Schema.optional(Schema.Number),
});

/**
 * Reference to a stored image with its optional size and role metadata.
 */
export type ImageReference = typeof ImageReferenceSchema.Type;

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export const OptionalReferenceSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  key: Schema.String,
  purpose: Schema.String,
});

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export type OptionalReference = typeof OptionalReferenceSchema.Type;

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
const BoundingBoxSchema = Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number]);

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
export type BoundingBox = typeof BoundingBoxSchema.Type;

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export const LayoutRowSchema = Schema.Struct({
  desc: Schema.String,
  from: Schema.NullOr(Schema.String),
  id: Schema.String,
  src_bbox: Schema.NullOr(BoundingBoxSchema),
  tgt_bbox: Schema.NullOr(BoundingBoxSchema),
});

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export type LayoutRow = typeof LayoutRowSchema.Type;

/**
 * One outfit option, with its title and description.
 */
export const OutfitSchema = Schema.Struct({
  description: Schema.String,
  title: Schema.String,
});

/**
 * One outfit option, with its title and description.
 */
export type Outfit = typeof OutfitSchema.Type;

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export const ReferenceSetSchema = Schema.Struct({
  person: Schema.optional(ImageReferenceSchema),
  references: Schema.Array(OptionalReferenceSchema),
  scene: Schema.optional(ImageReferenceSchema),
});

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export type ReferenceSet = typeof ReferenceSetSchema.Type;

/**
 * The complete composition a generation was submitted with, kept so follow-up drafts can branch from it.
 */
export const GenerationInputSchema = Schema.Struct({
  boxes: Schema.Array(LayoutRowSchema),
  choices: ChoicesSchema,
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.NullOr(ParentSchema),
  person: ImageReferenceSchema,
  prompt: Schema.String,
  references: Schema.Array(OptionalReferenceSchema),
  resolution: Schema.String,
  scene: ImageReferenceSchema,
});

/**
 * The complete composition a generation was submitted with, kept so follow-up drafts can branch from it.
 */
export type GenerationInput = typeof GenerationInputSchema.Type;

/**
 * Pixel dimensions of an image.
 */
export const DimensionsSchema = Schema.Struct({
  height: Schema.Number,
  width: Schema.Number,
});

/**
 * Pixel dimensions of an image.
 */
export type Dimensions = typeof DimensionsSchema.Type;

/**
 * Image bytes together with their MIME type.
 */
export const ImageBytesSchema = Schema.Struct({
  data: Schema.Uint8Array,
  mime: Schema.String,
});

/**
 * Image bytes together with their MIME type.
 */
export type ImageBytes = typeof ImageBytesSchema.Type;

/**
 * Statuses BFL reports for a submitted job.
 */
export const ProviderStatusSchema = Schema.Literals(['Pending', 'Reasoning', 'Generating', 'Ready', 'Error', 'Failed', 'Content Moderated', 'Request Moderated', 'Task not found']);

/**
 * Statuses BFL reports for a submitted job.
 */
export type ProviderStatus = typeof ProviderStatusSchema.Type;

/**
 * Lifecycle of a generation: the provider statuses plus the states Studio itself assigns while submitting,
 * after an uncertain or rejected submission and after deletion.
 */
export const GenerationStatusSchema = Schema.Literals([...ProviderStatusSchema.literals, 'Submitting', 'Unknown', 'Rejected', 'Deleted']);

/**
 * Lifecycle of a generation.
 */
export type GenerationStatus = typeof GenerationStatusSchema.Type;

/**
 * The outcome of a submission: BFL accepted it and returned its polling URL, or rejected it before any paid
 * work started.
 */
export const ProviderSubmissionSchema = Schema.Union([
  Schema.Struct({ bfl_id: Schema.String, cost: Schema.Unknown, polling_url: Schema.String, status: Schema.Literal('Pending') }),
  Schema.Struct({ message: Schema.String, status: Schema.Literal('Rejected') }),
]);

/**
 * The outcome of a submission: BFL accepted it or rejected it before any paid work started.
 */
export type ProviderSubmission = typeof ProviderSubmissionSchema.Type;

/**
 * The image provider's response when polling a generation's status.
 */
export const ProviderObservationSchema = Schema.Struct({
  details: Schema.optional(Schema.Struct({ error: Schema.optional(Schema.Unknown) })),
  error: Schema.optional(Schema.Unknown),
  progress: Schema.optional(Schema.Unknown),
  result: Schema.optional(Schema.Struct({ sample: Schema.optional(Schema.String) })),
  status: ProviderStatusSchema,
});

/**
 * The image provider's response when polling a generation's status.
 */
export type ProviderObservation = typeof ProviderObservationSchema.Type;

/**
 * The `file` argument of an attachment call: absent, or whatever JSON the host sent.
 * The attachment adapter validates it as a native file reference, so it can report a precise diagnostic.
 */
export type AttachmentFileInput = Schema.Json | undefined;
