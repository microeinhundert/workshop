import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { DraftAddressSchema } from '#src/features/drafts/model/draft-views.ts';
import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { GroupProjectionSchema } from '#src/features/generations/model/group-projection.ts';
import { shownInput } from '#src/features/generations/model/shown-input.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';

/**
 * Fields every listing and history card shows: the generation, when and how it was made, its status and prompt, plus
 * its preview image and page once available. Cards narrow these fields; their order is the order of the hydrated page
 * props.
 */
const CARD_FIELDS = {
  ...Struct.pick(Generation.fields, ['created', 'draftId', 'requestId', 'resolution', 'status']),
  imageUrl: Schema.optionalKey(Schema.String),
  input: shownInput(['prompt']),
  viewUrl: Schema.optionalKey(Schema.String),
};

/**
 * Listing card of a generation group, with its member counts, cover image and group page.
 */
export const GroupCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  ...GroupProjectionSchema.fields,
  kind: Schema.Literal('group'),
  viewUrl: Schema.String,
});

/**
 * Listing card of a single generation, with its favorite time when it is a favorite and the reason it failed when it
 * did; finished generations link to their result page.
 */
export const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  ...FAVORITE_FIELDS,
  ...Struct.pick(Generation.fields, ['error']),
  kind: Schema.Literal('single'),
});

/**
 * Any listing card: a group or a single generation, told apart by its `kind`.
 */
export const GenerationCardSchema = Schema.Union([GroupCardSchema, SingleCardSchema]).pipe(Schema.toTaggedUnion('kind'));

/**
 * Where a page of a draft's history starts: the draft, and where in its history the page begins.
 */
export const HistoryStartSchema = /* @__PURE__ */ ListingStartSchema.mapFields(/* @__PURE__ */ Struct.assign(DraftAddressSchema.fields));

/**
 * One page of a listing and the cursors of the next, older page and of the previous, newer page.
 */
export const ListingPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  nextCursor: Schema.OptionFromOptionalKey(ListingCursorSchema),
  previousCursor: Schema.OptionFromOptionalKey(ListingCursorSchema),
});

/**
 * One page of a listing.
 */
export type ListingPage = typeof ListingPageSchema.Type;

/**
 * History entry of a single generation: the layout and parent it was generated from as well as its prompt.
 */
const HistoryEntrySchema = Schema.Struct({
  ...CARD_FIELDS,
  input: shownInput(['boxes', 'parent', 'prompt']),
  kind: Schema.Literal('single'),
});

/**
 * One page of a draft's generation history, with the draft's own parent and the cursor of the next page.
 */
export const HistoryPageSchema = Schema.Struct({
  draftId: DraftIdSchema,
  generations: Schema.Array(Schema.Union([GroupCardSchema, HistoryEntrySchema])),
  nextCursor: Schema.OptionFromOptionalKey(ListingCursorSchema),
  parent: COMPOSITION_FIELDS.parent,
});
