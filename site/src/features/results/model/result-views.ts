import { Schema } from 'effect';

import { PromptDetailsSchema } from '@/shared/model/view-models';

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
 * was generated from, its download and the stored image its previews are sized from.
 */
export const ResultInfoSchema = Schema.Struct({
  download_url: Schema.String,
  draft_id: Schema.String,
  height: Schema.Int,
  mime: Schema.String,
  preview_url: Schema.String,
  prompt: PromptDetailsSchema,
  request_id: Schema.String,
  size_bytes: Schema.Int,
  width: Schema.Int,
});
