import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { DraftAddressSchema } from '#src/features/drafts/model/draft-views.ts';
import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { GroupProjectionSchema } from '#src/features/generations/model/group-projection.ts';
import { shownInput } from '#src/features/generations/model/shown-input.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';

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
 * Listing card of a single generation, with its favorite time when it is a favorite; finished generations link to
 * their result page.
 */
export const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  ...FAVORITE_FIELDS,
  kind: Schema.Literal('single'),
});

/**
 * Any listing card: a group or a single generation, told apart by its `kind`.
 */
export const GenerationCardSchema = Schema.Union([GroupCardSchema, SingleCardSchema]).pipe(Schema.toTaggedUnion('kind'));

/**
 * Where a listing or a draft's history starts: after the cursor it names, or at the newest generation when it names
 * none.
 */
export const PagePositionSchema = Schema.Struct({
  cursor: Schema.optionalKey(ListingCursorSchema),
});

/**
 * Where a listing or a draft's history starts.
 */
export type PagePosition = typeof PagePositionSchema.Type;

/**
 * Where a draft's history starts: the draft, and the position of its first entry.
 */
export const HistoryPositionSchema = PagePositionSchema.mapFields(Struct.assign(DraftAddressSchema.fields));

/**
 * Which generations the library shows besides all of them: only the favorites.
 */
export const LibraryFilterSchema = Schema.Literal('favorites');

/**
 * What a library URL's query names: the page's position and, optionally, the filter of the generations it shows.
 */
export const LibraryQuerySchema = Schema.Struct({
  ...PagePositionSchema.fields,
  filter: Schema.optionalKey(LibraryFilterSchema),
});

/**
 * What a library URL's query names.
 */
export type LibraryQuery = typeof LibraryQuerySchema.Type;

/**
 * Where the page a library query names starts, whichever generations it shows.
 */
export const libraryPosition = (query: LibraryQuery): PagePosition => {
  return Struct.omit(query, ['filter']);
};

/**
 * One page of a listing and the cursor of the next page.
 */
export const ListingPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  nextCursor: Schema.OptionFromOptionalKey(ListingCursorSchema),
});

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
