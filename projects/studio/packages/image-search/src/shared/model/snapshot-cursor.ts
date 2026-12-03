import { LookupTable } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

import { CommonsContinuationSchema } from '#src/features/commons/model/commons-continuation.ts';
import { COMMONS_PAGE_SIZE } from '#src/features/commons/model/commons-page-size.ts';
import { FlickrContinuationSchema } from '#src/features/flickr/model/flickr-continuation.ts';
import { FLICKR_PAGE_SIZE } from '#src/features/flickr/model/flickr-page-size.ts';
import { OpenverseContinuationSchema } from '#src/features/openverse/model/openverse-continuation.ts';
import { OPENVERSE_PAGE_SIZE } from '#src/features/openverse/model/openverse-page-size.ts';
import { SnapshotIdSchema, type SnapshotProviderName, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * The most providers one round holds: Commons, Openverse and Flickr.
 */
const MAX_ROUND_PROVIDERS = 3;

/**
 * Longest search cursor accepted, rejecting oversized values before they are decoded.
 */
const MAX_CURSOR_LENGTH = 12_288;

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
 * The most merged candidates one round of a search holds: the pages of the three providers together, which bounds how far
 * into a round a cursor can claim a page got.
 */
export const MAX_ROUND_CANDIDATES = COMMONS_PAGE_SIZE + OPENVERSE_PAGE_SIZE + FLICKR_PAGE_SIZE;

/**
 * The most candidates each provider's page holds, the page size the finder asks it for: a page with more is no answer the
 * finder can page through, since its round would outgrow what a cursor can hold.
 */
export const PROVIDER_PAGE_SIZES = LookupTable.make<SnapshotProviderName, number>({
  commons: COMMONS_PAGE_SIZE,
  flickr: FLICKR_PAGE_SIZE,
  openverse: OPENVERSE_PAGE_SIZE,
});

/**
 * The round a page ended inside: the providers whose pages formed it, which the next search asks again at the positions of
 * the cursor and merges the same way, and the origin keys of the photographs the page and the pages before it showed of
 * the round (at most {@link MAX_ROUND_CANDIDATES}), which the next search leaves out of the round's merged candidates. A
 * round is rebuilt from exactly these providers, so a provider that failed or recovered since cannot move the candidates, and
 * shown by their keys, so a round that shrank cannot skip one.
 */
export const ResumedRoundSchema = Schema.Struct({
  providers: Schema.Array(SnapshotProviderNameSchema).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_ROUND_PROVIDERS)),
  shown: Schema.Array(SnapshotIdSchema).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_ROUND_CANDIDATES)),
});

/**
 * The round a page ended inside, as {@link ResumedRoundSchema} decodes it.
 */
export type ResumedRound = typeof ResumedRoundSchema.Type;

/**
 * Where a search continues at each provider, and the round the page it follows ended inside, if it did. A provider the
 * cursor does not name starts at its first page.
 */
export const SearchPositionSchema = Schema.Struct({
  commons: Schema.optionalKey(CommonsContinuationSchema.pipe(providerPositionOf)),
  flickr: Schema.optionalKey(FlickrContinuationSchema.pipe(providerPositionOf)),
  openverse: Schema.optionalKey(OpenverseContinuationSchema.pipe(providerPositionOf)),
  resumed: Schema.optionalKey(ResumedRoundSchema),
});

/**
 * Where a search continues, as {@link SearchPositionSchema} decodes it.
 */
export type SearchPosition = typeof SearchPositionSchema.Type;

/**
 * The position a cursor carries, as base64url JSON text, so clients pass it back without reading it. One cursor holds
 * one position per provider.
 */
export const CursorPositionSchema = Schema.toType(SnapshotCursorSchema).pipe(Schema.decodeTo(/* @__PURE__ */ Schema.StringFromBase64Url.pipe(Schema.decodeTo(Schema.fromJsonString(SearchPositionSchema)))));
