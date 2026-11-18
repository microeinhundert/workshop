import { Schema } from 'effect';

import { BulkCountsSchema } from '@/shared/model/view-models';

/**
 * Shorthand for optional struct fields that may also hold `undefined`, as stored records do.
 */
const optional = Schema.optional;

/**
 * Array schema whose decoded type is mutable, matching the record types in `types.ts`.
 */
const mutableArray = <Item extends Schema.Constraint>(schema: Item) => {
  return Schema.mutable(Schema.Array(schema));
};

/**
 * Any JSON object with string keys and unchecked values.
 */
export const UnknownRecord = Schema.Record(Schema.String, Schema.Unknown);

/**
 * Reference to the generation a composition was derived from.
 */
export const ParentSchema = Schema.Struct({
  draft_id: Schema.String,
  request_id: Schema.String,
});

/**
 * Reference to a stored image with its optional size and role metadata.
 */
export const ImageReferenceSchema = Schema.Struct({
  height: optional(Schema.Number),
  id: Schema.String,
  key: optional(Schema.String),
  mime: optional(Schema.String),
  purpose: optional(Schema.String),
  size_bytes: optional(Schema.Number),
  width: optional(Schema.Number),
});

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export const OptionalReferenceSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  key: Schema.String,
  purpose: Schema.String,
});

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
const BoundingBoxSchema = Schema.mutable(Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number]));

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
 * One outfit option, with its title and description.
 */
const OutfitSchema = Schema.Struct({
  description: Schema.String,
  title: Schema.String,
});

/**
 * Fields shared by a saved composition and the input stored with a generation.
 */
const INPUT_FIELDS = {
  boxes: optional(mutableArray(LayoutRowSchema)),
  choices: optional(UnknownRecord),
  outfits: optional(mutableArray(OutfitSchema)),
  parent: optional(Schema.NullOr(ParentSchema)),
  person: optional(ImageReferenceSchema),
  prompt: optional(Schema.String),
  reference_mode: optional(Schema.NullOr(Schema.String)),
  references: optional(mutableArray(OptionalReferenceSchema)),
  resolution: optional(Schema.String),
  scene: optional(ImageReferenceSchema),
};

/**
 * A saved composition (draft) record as stored in R2.
 */
export const CompositionSchema = Schema.Struct({
  ...INPUT_FIELDS,
  id: Schema.String,
  lastJob: optional(Schema.String),
  revision_instruction: optional(Schema.String),
  revision_pending: optional(Schema.Boolean),
  updated: optional(Schema.String),
});

/**
 * The composition input a generation was submitted with.
 */
export const InputSchema = Schema.Struct(INPUT_FIELDS);

/**
 * A single generation record as stored in R2.
 */
export const GenerationSchema = Schema.Struct({
  aspect_ratio: optional(Schema.String),
  batch_id: optional(Schema.String),
  batch_index: optional(Schema.Number),
  bfl_id: optional(Schema.String),
  cost: optional(Schema.Unknown),
  created: optional(Schema.String),
  deleted_at: optional(Schema.String),
  draft_id: Schema.String,
  error: optional(Schema.NullOr(Schema.String)),
  id: Schema.String,
  input: optional(InputSchema),
  message: optional(Schema.String),
  polling_url: optional(Schema.String),
  progress: optional(Schema.Unknown),
  resolution: optional(Schema.String),
  result_source_url: optional(Schema.String),
  status: Schema.String,
  submitted_prompt: optional(Schema.String),
});

/**
 * A bulk generation record as stored in R2: its member requests and a cached status projection.
 */
export const BulkSchema = Schema.Struct({
  created: optional(Schema.String),
  deleted_at: optional(Schema.String),
  draft_id: Schema.String,
  id: Schema.String,
  kind: Schema.Literal('bulk'),
  members: mutableArray(Schema.String),
  projection: optional(
    Schema.Struct({
      counts: BulkCountsSchema,
      cover_request_id: Schema.NullOr(Schema.String),
      status: Schema.String,
    }),
  ),
  request_id: Schema.String,
  snapshot: optional(CompositionSchema),
  status: Schema.String,
  submitted_prompt: optional(Schema.String),
});

/**
 * Any stored job: a bulk generation or a single generation.
 */
export const JobSchema = Schema.Union([BulkSchema, GenerationSchema]);

/**
 * Pixel dimensions of an image.
 */
export const DimensionsSchema = Schema.Struct({
  height: Schema.Number,
  width: Schema.Number,
});

/**
 * Encrypted provider credential as stored in R2: Base64 ciphertext and initialization vector.
 */
export const CredentialSchema = Schema.Struct({
  data: Schema.String,
  iv: Schema.String,
});

/**
 * The image provider's response to a submitted generation request.
 */
export const ProviderSubmissionSchema = Schema.Struct({
  cost: optional(Schema.Unknown),
  id: Schema.String,
  polling_url: Schema.String,
});

/**
 * The image provider's response when polling a generation's status.
 */
export const ProviderObservationSchema = Schema.Struct({
  details: optional(Schema.Struct({ error: optional(Schema.Unknown) })),
  error: optional(Schema.Unknown),
  progress: optional(Schema.Unknown),
  result: optional(Schema.Struct({ sample: optional(Schema.String) })),
  status: Schema.String,
});
