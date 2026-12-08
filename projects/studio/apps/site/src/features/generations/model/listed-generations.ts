import { type DateTime, Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { standingStatus } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { type GroupProjection, SavedProjectionSchema, saveProjection, standingProjection } from '#src/features/generations/model/group-projection.ts';
import { shownInput } from '#src/features/generations/model/shown-input.ts';

/**
 * Encodes a group's projection as its stored body holds it.
 */
const encodeProjection = Schema.encodeEffect(SavedProjectionSchema);

/**
 * The projection of a group whose members were never projected: the projection of none, encoded as a stored body
 * holds it.
 */
const UNPROJECTED = encodeProjection(saveProjection([]));

/**
 * An individual generation as a listing reads it from its stored record: the fields its card and its history entry
 * show, nothing else of the record decoded, marked as a single card.
 */
export const ListedGenerationSchema = Schema.Struct({
  ...Struct.pick(Generation.fields, ['created', 'draftId', 'error', 'favoritedAt', 'requestId', 'resolution', 'status']),
  input: shownInput(['boxes', 'parent', 'prompt']),
  kind: Schema.tagDefaultOmit('single'),
});

/**
 * An individual generation as a listing reads it.
 */
type ListedGeneration = typeof ListedGenerationSchema.Type;

/**
 * A generation group as a listing reads it from its stored record: the fields its card shows and the last projection
 * of its members, which a group whose members were never projected reads as the projection of none.
 */
export const ListedGroupSchema = Schema.Struct({
  ...Struct.pick(GenerationGroup.fields, ['created', 'draftId', 'kind', 'requestId', 'resolution', 'status']),
  input: Schema.optionalKey(Schema.Struct(Struct.pick(COMPOSITION_FIELDS, ['prompt']))),
  projection: SavedProjectionSchema.pipe(Schema.withDecodingDefaultKey(UNPROJECTED)),
});

/**
 * A generation group as a listing reads it.
 */
type ListedGroup = typeof ListedGroupSchema.Type;

/**
 * The card a listing shows for a group, before its links.
 */
type GroupCard = GroupProjection & Omit<ListedGroup, 'projection' | keyof GroupProjection>;

/**
 * The card a listing shows for an individual generation at a time: the generation with the status it stands at
 * (`standingStatus`).
 */
export const generationCard = (generation: ListedGeneration, now: DateTime.Utc): ListedGeneration => {
  return Struct.assign(generation, {
    status: standingStatus(generation, now),
  });
};

/**
 * The card a listing shows for a group at a time: the group with its members' projection as it stands then
 * (`standingProjection`) in place of its own status.
 */
export const groupCard = (group: ListedGroup, now: DateTime.Utc): GroupCard => {
  return Struct.assign(Struct.omit(group, ['projection']), standingProjection(group.projection, now));
};

/**
 * A card a listing shows, before its links: an individual generation or a group.
 */
export type ListedCard = GroupCard | ListedGeneration;
