import { Context, type Option } from 'effect';

import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { GenerationRef, Identifier } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that keeps which group each of the signed-in user's generations belongs to. A membership reads as the record's
 * `groupId`: a member claimed into its group names it from the start, and `start` moves a live generation that is
 * alone into a new group, storing the group in the same atomic write and answering the group the generation belongs to
 * afterwards, none when it is deleted or unknown. `groupOf` answers the group a generation belongs to, and `members`
 * lists a group's members, tombstones included, in the order they were created.
 */
export interface GroupMembershipRepository {
  readonly groupOf: (ref: GenerationRef) => Operation<Option.Option<Identifier>>;
  readonly members: (group: GenerationRef) => Operation<readonly Generation[]>;
  readonly start: (original: GenerationRef, group: GenerationGroup) => Operation<Option.Option<Identifier>>;
}

/**
 * The signed-in user's group memberships. Request-scoped: each request provides the one bound to its own user, so use
 * cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class GroupMemberships extends Context.Service<GroupMemberships, GroupMembershipRepository>()('@studio/site/features/generations/model/group-membership-repository/GroupMemberships') {}
