import { Schema } from 'effect';

const optional = Schema.optional;
const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));
export const UnknownRecord = Schema.Record(Schema.String, Schema.Unknown);
export const ParentSchema = Schema.Struct({
  draft_id: Schema.String,
  request_id: Schema.String,
});
export const ImageReferenceSchema = Schema.Struct({
  id: Schema.String,
  mime: optional(Schema.String),
  width: optional(Schema.Number),
  height: optional(Schema.Number),
  size_bytes: optional(Schema.Number),
  key: optional(Schema.String),
  purpose: optional(Schema.String),
});
export const OptionalReferenceSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  key: Schema.String,
  purpose: Schema.String,
});
const Box = Schema.mutable(
  Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number]),
);
export const LayoutRowSchema = Schema.Struct({
  id: Schema.String,
  from: Schema.NullOr(Schema.String),
  src_bbox: Schema.NullOr(Box),
  tgt_bbox: Schema.NullOr(Box),
  desc: Schema.String,
});
const OutfitSchema = Schema.Struct({
  title: Schema.String,
  description: Schema.String,
});
const inputFields = {
  scene: optional(ImageReferenceSchema),
  person: optional(ImageReferenceSchema),
  references: optional(array(OptionalReferenceSchema)),
  resolution: optional(Schema.String),
  choices: optional(UnknownRecord),
  prompt: optional(Schema.String),
  boxes: optional(array(LayoutRowSchema)),
  outfits: optional(array(OutfitSchema)),
  parent: optional(Schema.NullOr(ParentSchema)),
  reference_mode: optional(Schema.NullOr(Schema.String)),
};
export const CompositionSchema = Schema.Struct({
  id: Schema.String,
  ...inputFields,
  revision_pending: optional(Schema.Boolean),
  revision_instruction: optional(Schema.String),
  updated: optional(Schema.String),
  lastJob: optional(Schema.String),
});
export const InputSchema = Schema.Struct(inputFields);
export const GenerationSchema = Schema.Struct({
  id: Schema.String,
  draft_id: Schema.String,
  status: Schema.String,
  created: optional(Schema.String),
  input: optional(InputSchema),
  submitted_prompt: optional(Schema.String),
  resolution: optional(Schema.String),
  aspect_ratio: optional(Schema.String),
  bfl_id: optional(Schema.String),
  polling_url: optional(Schema.String),
  result_source_url: optional(Schema.String),
  cost: optional(Schema.Unknown),
  progress: optional(Schema.Unknown),
  error: optional(Schema.NullOr(Schema.String)),
  message: optional(Schema.String),
  deleted_at: optional(Schema.String),
  batch_id: optional(Schema.String),
  batch_index: optional(Schema.Number),
});
const Counts = Schema.Struct({
  ready: Schema.Number,
  queued: Schema.Number,
  active: Schema.Number,
  failed: Schema.Number,
  unknown: Schema.Number,
  deleted: Schema.Number,
});
export const BulkSchema = Schema.Struct({
  id: Schema.String,
  draft_id: Schema.String,
  request_id: Schema.String,
  kind: Schema.Literal('bulk'),
  status: Schema.String,
  created: optional(Schema.String),
  members: array(Schema.String),
  snapshot: optional(CompositionSchema),
  submitted_prompt: optional(Schema.String),
  deleted_at: optional(Schema.String),
  projection: optional(
    Schema.Struct({
      counts: Counts,
      status: Schema.String,
      cover_request_id: Schema.NullOr(Schema.String),
    }),
  ),
});
export const JobSchema = Schema.Union([BulkSchema, GenerationSchema]);
export const DimensionsSchema = Schema.Struct({
  width: Schema.Number,
  height: Schema.Number,
});
export const CredentialSchema = Schema.Struct({
  iv: Schema.String,
  data: Schema.String,
});
export const ProviderSubmissionSchema = Schema.Struct({
  id: Schema.String,
  polling_url: Schema.String,
  cost: optional(Schema.Unknown),
});
export const ProviderObservationSchema = Schema.Struct({
  status: Schema.String,
  progress: optional(Schema.Unknown),
  error: optional(Schema.Unknown),
  details: optional(Schema.Struct({ error: optional(Schema.Unknown) })),
  result: optional(Schema.Struct({ sample: optional(Schema.String) })),
});
