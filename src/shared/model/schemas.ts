import { Schema } from 'effect';

import { GenerationRefWire } from '@/shared/model/identity';

/**
 * Output resolutions the provider supports.
 */
export const RESOLUTIONS = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'] as const;

/**
 * An output resolution the provider supports.
 */
export const ResolutionSchema = Schema.Literals(RESOLUTIONS);

/**
 * An output resolution the provider supports.
 */
export type Resolution = typeof ResolutionSchema.Type;

/**
 * Output resolution used when a draft does not choose one.
 */
export const DEFAULT_RESOLUTION: Resolution = '2k';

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
 * Reference to the generation a composition was derived from, in the wire form of its generation reference.
 */
export const ParentSchema = Schema.toEncoded(GenerationRefWire);

/**
 * Reference to the generation a composition was derived from.
 */
export type ParentRef = typeof ParentSchema.Type;

/**
 * Reference to a stored image with its optional size and role metadata.
 */
export const ImageReferenceSchema = Schema.Struct({
  height: Schema.optional(Schema.Int),
  id: Schema.String,
  key: Schema.optional(Schema.String),
  mime: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
  size_bytes: Schema.optional(Schema.Int),
  width: Schema.optional(Schema.Int),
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
const BoundingBoxSchema = Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]);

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
  resolution: ResolutionSchema,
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
  height: Schema.Int,
  width: Schema.Int,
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
