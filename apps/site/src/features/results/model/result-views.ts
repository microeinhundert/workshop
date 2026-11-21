import { GenerationRefSchema } from '@studio/shared/model/identifiers.ts';
import { ASSET_TYPE_AND_SIZE_FIELDS } from '@studio/shared/model/stored-asset.ts';
import { Schema, Struct } from 'effect';

import { PromptDetailsSchema } from '#src/features/generations/model/prompt-details.ts';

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
 * The position of a result chunk without its bytes, as the model reads it in the text summary.
 */
export const ResultChunkPositionSchema = ResultChunkSchema.mapFields(Struct.omit(['data']));

/**
 * What the detail page of a finished generation shows: its stored image's type, size and dimensions, the prompt it
 * was generated from, its download and its detail-sized preview.
 */
export const ResultInfoSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  ...ASSET_TYPE_AND_SIZE_FIELDS,
  downloadUrl: Schema.String,
  height: Schema.Int,
  previewUrl: Schema.String,
  prompt: PromptDetailsSchema,
  width: Schema.Int,
});
