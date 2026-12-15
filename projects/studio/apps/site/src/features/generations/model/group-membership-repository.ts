import { Context, type Option } from 'effect';

import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { ListedMember } from '#src/features/generations/model/listed-member.ts';
import type { GenerationRef, RequestId } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that keeps which group each of the signed-in user's generations belongs to. A membership reads as the record's
 * `groupId`: a member claimed into its group names it from the start.
 */
export interface GroupMembershipRepository {
  /**
   * Answers the group a generation belongs to.
   */
  readonly groupOf: (ref: GenerationRef) => Operation<Option.Option<RequestId>>;
  /**
   * Lists a group's members, tombstones included, in the order they were created, each without the input and prompt it
   * was submitted with: a `ListedMember` says how it stands and has no way to be saved, since a save would drop both.
   */
  readonly members: (group: GenerationRef) => Operation<readonly ListedMember[]>;
  /**
   * Moves a live generation that is alone into a new group, storing the group and claiming the new group's other
   * first member in the same atomic write, unless a record under that member's key exists, and answers the group the
   * generation belongs to afterwards, none when it stays alone, is deleted or is unknown.
   */
  readonly start: (original: GenerationRef, group: GenerationGroup, member: Generation) => Operation<Option.Option<RequestId>>;
}

/**
 * The signed-in user's group memberships. Request-scoped: each request provides the one bound to its own user, so use
 * cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class GroupMemberships extends Context.Service<GroupMemberships, GroupMembershipRepository>()('@microeinhundert/studio-site/features/generations/model/group-membership-repository/GroupMemberships') {}
