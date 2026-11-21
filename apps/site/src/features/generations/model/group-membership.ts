import { Schema } from 'effect';

import { IdentifierSchema } from '#src/shared/model/identifiers.ts';

/**
 * How a generation joined its group: as one image of a request for several, or as the repeat of another generation.
 */
export const GroupOriginSchema = Schema.Literals(['bulk', 'repeat']);

/**
 * How a generation joined its group.
 */
export type GroupOrigin = typeof GroupOriginSchema.Type;

/**
 * Where a new generation joins: the request id of its group in the same draft, how it joins and, for a repeat, the
 * request id of the generation it repeats, which belongs to the same draft.
 */
export const GroupMembershipSchema = Schema.Struct({
  groupId: IdentifierSchema,
  origin: GroupOriginSchema,
  repeatOf: Schema.optionalKey(IdentifierSchema),
});

/**
 * Where a new generation joins its group.
 */
export type GroupMembership = typeof GroupMembershipSchema.Type;
