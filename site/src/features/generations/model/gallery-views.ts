import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '@/features/drafts/model/composition-fields';
import { GenerationInputSchema } from '@/features/drafts/model/generation-input';
import { Generation } from '@/features/generations/model/generation';
import { GroupStatusSchema } from '@/features/generations/model/group-status';
import { GroupCountsSchema } from '@/shared/model/group-counts';
import { withWireRef } from '@/shared/model/identity';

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
  image_url: Schema.optionalKey(Schema.String),
  input: shownInput(['prompt']),
  view_url: Schema.optionalKey(Schema.String),
};

/**
 * Gallery card of a generation group, with its member counts, cover image and group page.
 */
export const GroupCardSchema = withWireRef(
  Schema.Struct({
    ...CARD_FIELDS,
    count: Schema.Int,
    counts: GroupCountsSchema,
    cover_request_id: Schema.OptionFromOptionalKey(Schema.String),
    kind: Schema.Literal('bulk'),
    status: GroupStatusSchema,
    view_url: Schema.String,
  }),
);

/**
 * Gallery card of a single generation; finished generations link to their result page.
 */
export const SingleCardSchema = withWireRef(Schema.Struct({ ...CARD_FIELDS, kind: Schema.optionalKey(Schema.Literal('single')) }));

/**
 * Any gallery card: a group or a single generation.
 */
export const GenerationCardSchema = Schema.Union([GroupCardSchema, SingleCardSchema]);

/**
 * Longest listing cursor accepted, rejecting oversized values before they reach storage listing.
 */
const MAX_CURSOR_LENGTH = 4096;

/**
 * Where the gallery or a draft's history starts: after the cursor it names, or at the newest generation when it names
 * none. A cursor is never empty nor longer than any cursor storage issues.
 */
export const GalleryPositionSchema = Schema.Struct({ cursor: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(MAX_CURSOR_LENGTH))) });

/**
 * One page of the gallery and the cursor of the next page.
 */
export const GalleryPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  next_cursor: Schema.OptionFromOptionalKey(Schema.String),
});

/**
 * History entry of a single generation: the layout and parent it was generated from as well as its prompt.
 */
const HistoryEntrySchema = withWireRef(Schema.Struct({ ...CARD_FIELDS, input: shownInput(['boxes', 'parent', 'prompt']) }));

/**
 * One page of a draft's generation history, with the draft's own parent and the cursor of the next page.
 */
export const HistoryPageSchema = Schema.Struct({
  draft_id: Schema.String,
  generations: Schema.Array(Schema.Union([GroupCardSchema, HistoryEntrySchema])),
  next_cursor: Schema.OptionFromOptionalKey(Schema.String),
  parent: COMPOSITION_FIELDS.parent,
});
