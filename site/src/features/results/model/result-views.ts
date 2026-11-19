import { Schema } from 'effect';

import { GENERATION_REF_WIRE_KEYS, GenerationRefSchema } from '@/shared/model/identity';
import { PromptDetailsSchema } from '@/shared/model/prompt-details';

/**
 * Where a chunk of a stored result sits: its offsets, the result's total size and whether it is the last one.
 */
const CHUNK_POSITION_FIELDS = {
  eof: Schema.Boolean,
  mime: Schema.String,
  next_offset: Schema.Int,
  offset: Schema.Int,
  total_bytes: Schema.Int,
};

/**
 * The position of a result chunk without its bytes, as the model reads it in the text summary.
 */
export const ResultChunkPositionSchema = Schema.Struct(CHUNK_POSITION_FIELDS);

/**
 * One slice of a stored result; its bytes travel as base64 under `data`.
 */
export const ResultChunkSchema = Schema.Struct({ ...CHUNK_POSITION_FIELDS, bytes: Schema.Uint8ArrayFromBase64 }).pipe(Schema.encodeKeys({ bytes: 'data' }));

/**
 * What the detail page of a finished generation shows: its stored image's type, size and dimensions, the prompt it
 * was generated from, its download and its detail-sized preview.
 */
export const ResultInfoSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  download_url: Schema.String,
  height: Schema.Int,
  mime: Schema.String,
  preview_url: Schema.String,
  prompt: PromptDetailsSchema,
  size: Schema.Int,
  width: Schema.Int,
}).pipe(Schema.encodeKeys({ ...GENERATION_REF_WIRE_KEYS, size: 'size_bytes' }));
