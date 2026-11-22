import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { DraftAddressSchema } from '#src/features/drafts/model/draft-views.ts';
import { GenerationInputSchema } from '#src/features/drafts/model/generation-input.ts';
import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { GroupProjectionSchema } from '#src/features/generations/model/group-projection.ts';

/**
 * The input a card shows of what its generation was made from, narrowed to the given input fields.
 */
const shownInput = <const Keys extends readonly (keyof typeof GenerationInputSchema.fields)[]>(keys: Keys) => {
  return Schema.optionalKey(Schema.Struct(Struct.pick(GenerationInputSchema.fields, keys)));
};

/**
 * Fields every gallery and history card shows: the generation, when and how it was made, its status and prompt, plus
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
 * Gallery card of a generation group, with its member counts, cover image and group page.
 */
export const GroupCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  ...GroupProjectionSchema.fields,
  kind: Schema.Literal('group'),
  viewUrl: Schema.String,
});

/**
 * Gallery card of a single generation, with its favorite time when it is a favorite; finished generations link to
 * their result page.
 */
export const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  ...FAVORITE_FIELDS,
  kind: Schema.Literal('single'),
});

/**
 * Any gallery card: a group or a single generation, told apart by its `kind`.
 */
export const GenerationCardSchema = Schema.Union([GroupCardSchema, SingleCardSchema]).pipe(Schema.toTaggedUnion('kind'));

/**
 * Longest listing cursor accepted, rejecting oversized values before they reach storage listing.
 */
const MAX_CURSOR_LENGTH = 4096;

/**
 * Where the gallery or a draft's history starts: after the cursor it names, or at the newest generation when it names
 * none. A cursor is never empty nor longer than any cursor storage issues.
 */
export const GalleryPositionSchema = Schema.Struct({
  cursor: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(MAX_CURSOR_LENGTH))),
});

/**
 * Where the gallery or a draft's history starts.
 */
export type GalleryPosition = typeof GalleryPositionSchema.Type;

/**
 * Where a draft's history starts: the draft, and the position of its first entry.
 */
export const HistoryPositionSchema = GalleryPositionSchema.mapFields(Struct.assign(DraftAddressSchema.fields));

/**
 * Which generations the gallery shows besides all of them: only the favorites.
 */
export const GalleryFilterSchema = Schema.Literal('favorites');

/**
 * What a gallery URL's query names: the page's position and, optionally, the filter of the generations it shows.
 */
export const GalleryQuerySchema = Schema.Struct({
  ...GalleryPositionSchema.fields,
  filter: Schema.optionalKey(GalleryFilterSchema),
});

/**
 * What a gallery URL's query names.
 */
export type GalleryQuery = typeof GalleryQuerySchema.Type;

/**
 * Where the page a gallery query names starts, whichever generations it shows.
 */
export const galleryPosition = (query: GalleryQuery): GalleryPosition => {
  return Struct.omit(query, ['filter']);
};

/**
 * One page of the gallery and the cursor of the next page.
 */
export const GalleryPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  nextCursor: Schema.OptionFromOptionalKey(Schema.String),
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
  draftId: Schema.String,
  generations: Schema.Array(Schema.Union([GroupCardSchema, HistoryEntrySchema])),
  nextCursor: Schema.OptionFromOptionalKey(Schema.String),
  parent: COMPOSITION_FIELDS.parent,
});
