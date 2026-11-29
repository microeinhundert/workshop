import { Schema } from 'effect';

import { CommonsContinuationSchema } from '#src/features/commons/model/commons-continuation.ts';

/**
 * Longest search cursor accepted, rejecting oversized values before they are decoded.
 */
const MAX_CURSOR_LENGTH = 4096;

/**
 * The cursor of a page of snapshots: opaque text a client passes back to continue the search after the page that
 * issued it.
 */
export const SnapshotCursorSchema = Schema.NonEmptyString.check(Schema.isMaxLength(MAX_CURSOR_LENGTH)).pipe(Schema.brand('SnapshotCursor'));

/**
 * The cursor of a page of snapshots, as {@link SnapshotCursorSchema} decodes it.
 */
export type SnapshotCursor = typeof SnapshotCursorSchema.Type;

/**
 * Where a search continues at each provider: the provider's own continuation, which only carries the parameters that provider continues with.
 */
export const SearchPositionSchema = Schema.Struct({
  commons: CommonsContinuationSchema,
});

/**
 * The position a cursor carries, as base64url JSON text, so clients pass it back without reading it.
 */
export const CursorPositionSchema = Schema.toType(SnapshotCursorSchema).pipe(Schema.decodeTo(Schema.StringFromBase64Url.pipe(Schema.decodeTo(Schema.fromJsonString(SearchPositionSchema)))));
