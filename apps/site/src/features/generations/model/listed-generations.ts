import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { GenerationInputSchema } from '#src/features/drafts/model/generation-input.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { type GroupProjection, GroupProjectionSchema, projectMembers } from '#src/features/generations/model/group-projection.ts';

/**
 * Encodes a group's projection as its stored body holds it.
 */
const encodeProjection = Schema.encodeEffect(GroupProjectionSchema);

/**
 * The projection of a group whose members were never projected: the projection of none, encoded as a stored body
 * holds it.
 */
const UNPROJECTED = encodeProjection(projectMembers([]));

/**
 * An individual generation as a listing reads it from its stored record: the fields its card and its history entry
 * show, nothing else of the record decoded, marked as a single card.
 */
export const ListedGenerationSchema = Schema.Struct({
  ...Struct.pick(Generation.fields, ['created', 'draftId', 'favoritedAt', 'requestId', 'resolution', 'status']),
  input: Schema.optionalKey(Schema.Struct(Struct.pick(GenerationInputSchema.fields, ['boxes', 'parent', 'prompt']))),
  kind: Schema.tagDefaultOmit('single'),
});

/**
 * A generation group as a listing reads it from its stored record: the fields its card shows and the last projection
 * of its members, which a group whose members were never projected reads as the projection of none.
 */
export const ListedGroupSchema = Schema.Struct({
  ...Struct.pick(GenerationGroup.fields, ['created', 'draftId', 'kind', 'requestId', 'resolution', 'status']),
  input: Schema.optionalKey(Schema.Struct(Struct.pick(COMPOSITION_FIELDS, ['prompt']))),
  projection: GroupProjectionSchema.pipe(Schema.withDecodingDefaultKey(UNPROJECTED)),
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
 * The card a listing shows for a group: the group with its members' projection in place of its own status.
 */
export const groupCard = (group: ListedGroup): GroupCard => {
  return Struct.assign(Struct.omit(group, ['projection']), group.projection);
};

/**
 * A card a listing shows, before its links: an individual generation or a group.
 */
export type ListedCard = GroupCard | typeof ListedGenerationSchema.Type;
