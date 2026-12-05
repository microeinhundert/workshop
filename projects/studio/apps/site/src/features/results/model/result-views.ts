import { Schema, Struct } from 'effect';

import { SubmittedLayoutRowSchema } from '#src/features/drafts/model/submitted-layout-row.ts';
import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { LineageRelationSchema } from '#src/features/generations/model/generation-lineage.ts';
import { PromptDetailsSchema } from '#src/features/generations/model/prompt-details.ts';
import { ResultReferenceSchema } from '#src/features/results/model/result-references.ts';
import { addressedInput, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { SceneCreditSchema } from '#src/shared/model/scene-credit.ts';
import { ASSET_TYPE_AND_SIZE_FIELDS } from '#src/shared/model/stored-asset.ts';

/**
 * One slice of a stored result: its bytes as base64, its offsets, the result's type and total size in bytes, and
 * whether it is the last one.
 */
export const ResultChunkSchema = Schema.Struct({
  ...ASSET_TYPE_AND_SIZE_FIELDS,
  data: Schema.Uint8ArrayFromBase64,
  eof: Schema.Boolean,
  nextOffset: Schema.Int,
  offset: Schema.Int,
});

/**
 * A request for one slice of a finished generation's stored result: the generation, and the byte offset the slice
 * starts at.
 */
export const ResultChunkRequestSchema = addressedInput({
  offset: Schema.Natural,
});

/**
 * The position of a result chunk without its bytes, as the model reads it in the text summary.
 */
export const ResultChunkPositionSchema = /* @__PURE__ */ ResultChunkSchema.mapFields(/* @__PURE__ */ Struct.omit(['data']));

/**
 * A link from a generation's detail page to a generation or group it relates to, and how it relates.
 */
export const LineageLinkSchema = Schema.Struct({
  relation: LineageRelationSchema,
  url: Schema.String,
});

/**
 * What the detail page of a finished generation shows: its stored image's type, size and dimensions, the prompt it
 * was generated from, the layout rows its request sent beside it as bounding boxes, the reference images it was submitted
 * with, its favorite time when it is a favorite, its download, its detail-sized preview and the links to where it
 * comes from and belongs.
 */
export const ResultInfoSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  ...FAVORITE_FIELDS,
  ...ASSET_TYPE_AND_SIZE_FIELDS,
  downloadUrl: Schema.String,
  height: Schema.Int,
  layout: Schema.Array(SubmittedLayoutRowSchema),
  lineage: Schema.Array(LineageLinkSchema),
  previewUrl: Schema.String,
  prompt: PromptDetailsSchema,
  references: Schema.Array(ResultReferenceSchema),
  sceneCredit: Schema.optionalKey(SceneCreditSchema),
  width: Schema.Int,
});
