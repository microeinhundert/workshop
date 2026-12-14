import { Number, Record, Schema } from 'effect';

import { CommonsContinuationSchema, PageNumberContinuationSchema } from '#src/shared/model/provider-continuations.ts';
import { PROVIDER_PAGE_SIZES } from '#src/shared/model/provider-page-sizes.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * The most providers one round holds: every provider there is.
 */
const MAX_ROUND_PROVIDERS = SnapshotProviderNameSchema.literals.length;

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
 * Where one provider's results continue: at their `start` (nothing of them is shown yet, or its last request failed),
 * at the provider's own continuation, which only carries the parameters that provider continues with, or `ended`, which
 * stays ended.
 */
const providerPositionOf = <Continuation extends Schema.Top>(continuation: Continuation) => {
  return Schema.Union([Schema.Literals(['start', 'ended']), continuation]);
};

/**
 * The most merged candidates one round of a search holds: the pages of the three providers together, which bounds how
 * far into a round a cursor can claim a page got.
 */
export const MAX_ROUND_CANDIDATES = /* @__PURE__ */ Number.sumAll(/* @__PURE__ */ Record.values(PROVIDER_PAGE_SIZES.entries));

/**
 * The round a page ended inside: the providers whose pages formed it, which the next search asks again at the positions
 * of the cursor and merges the same way, and the origin keys of the photographs the page and the pages before it showed
 * of the round (at most {@link MAX_ROUND_CANDIDATES}), which the next search leaves out of the round's merged
 * candidates. A round is rebuilt from exactly these providers, so a provider that failed or recovered since cannot move
 * the candidates, and shown by their keys, so a round that shrank cannot skip one.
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
  flickr: Schema.optionalKey(PageNumberContinuationSchema.pipe(providerPositionOf)),
  openverse: Schema.optionalKey(PageNumberContinuationSchema.pipe(providerPositionOf)),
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
