import { Schema } from 'effect';

import { CommonsContinuationSchema } from '#src/features/commons/model/commons-continuation.ts';
import { FlickrContinuationSchema } from '#src/features/flickr/model/flickr-continuation.ts';
import { OpenverseContinuationSchema } from '#src/features/openverse/model/openverse-continuation.ts';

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
 * Where one provider's results continue: at their `start` (nothing of them is shown yet, or its last request failed), at
 * the provider's own continuation, which only carries the parameters that provider continues with, or `ended`, which
 * stays ended.
 */
const providerPositionOf = <Continuation extends Schema.Top>(continuation: Continuation) => {
  return Schema.Union([Schema.Literals(['start', 'ended']), continuation]);
};

/**
 * How many candidates of its page a provider already showed: the page its position asks for is asked again, and the first
 * `skipped` of its candidates are passed over. A provider left out shows none of its page yet.
 */
export const SkippedCandidatesSchema = Schema.Struct({
  commons: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  flickr: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  openverse: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
});

/**
 * How many candidates of its page each provider showed already, as {@link SkippedCandidatesSchema} decodes it.
 */
export type SkippedCandidates = typeof SkippedCandidatesSchema.Type;

/**
 * Where a search continues at each provider, and how many candidates of the page each asks for were shown already. A
 * provider the cursor does not name starts at its first page.
 */
export const SearchPositionSchema = Schema.Struct({
  commons: Schema.optionalKey(CommonsContinuationSchema.pipe(providerPositionOf)),
  flickr: Schema.optionalKey(FlickrContinuationSchema.pipe(providerPositionOf)),
  openverse: Schema.optionalKey(OpenverseContinuationSchema.pipe(providerPositionOf)),
  skipped: Schema.optionalKey(SkippedCandidatesSchema),
});

/**
 * Where a search continues, as {@link SearchPositionSchema} decodes it.
 */
export type SearchPosition = typeof SearchPositionSchema.Type;

/**
 * The position a cursor carries, as base64url JSON text, so clients pass it back without reading it. One cursor holds
 * one position per provider.
 */
export const CursorPositionSchema = Schema.toType(SnapshotCursorSchema).pipe(Schema.decodeTo(Schema.StringFromBase64Url.pipe(Schema.decodeTo(Schema.fromJsonString(SearchPositionSchema)))));
