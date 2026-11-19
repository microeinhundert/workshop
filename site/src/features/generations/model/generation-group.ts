import { Array, type DateTime, Duration, Option, Result, Schema, String, Struct } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import { DEFAULT_RESOLUTION } from '@/features/drafts/model/composition-settings';
import type { Generation } from '@/features/generations/model/generation';
import { countStatuses, groupStatus, GroupStatusSchema, type MemberStatus, memberStatus } from '@/features/generations/model/group-status';
import { POLL_CHECK_INTERVAL } from '@/features/generations/model/polling-policy';
import { replaceFields } from '@/shared/lib/schema-fields';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError } from '@/shared/model/errors';
import { GroupCountsSchema } from '@/shared/model/group-counts';
import { GenerationRef, IdentifierSchema, requireGenerationRef } from '@/shared/model/identity';

/**
 * Largest group a single request may ask for, bounding paid BFL submissions per request ID.
 */
export const MAX_GROUP_COUNT = 50;

/**
 * Request ID prefix reserved for group members, so they can only be submitted through their group.
 */
const GROUP_MEMBER_PREFIX = 'bgi_';

/**
 * Whether a requested group size is a whole number within the allowed range.
 */
const isGroupCount = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: MAX_GROUP_COUNT, minimum: 1 })));

/**
 * Loaded member generations in group order, absent for members not submitted yet.
 */
export type GroupMemberJobs = readonly Option.Option<Generation>[];

/**
 * The first ready member, whose image represents the group in the gallery, or `null` while none is ready.
 */
const firstReadyRequestId = (items: readonly { readonly request_id: string; readonly status: MemberStatus }[]) => {
  return Array.findFirst(items, (item) => {
    return item.status === 'Ready';
  }).pipe(Option.map(Struct.get('request_id')), Option.getOrNull);
};

/**
 * The error a member shows: its provider error, else its status message, else `null`.
 */
const memberError = (job: Option.Option<Generation>) => {
  return job.pipe(
    Option.flatMap((generation) => {
      return Option.orElse(presentText(generation.error), () => {
        return presentText(generation.message);
      });
    }),
    Option.getOrNull,
  );
};

/**
 * Fails unless the requested group size is a whole number within the allowed range.
 */
export const requireGroupCount = (count: number): Result.Result<number, ValidationError> => {
  if (!isGroupCount(count)) {
    return Result.fail(ValidationError.make({ message: `Bulk count must be an integer from 1 to ${MAX_GROUP_COUNT}` }));
  }

  return Result.succeed(count);
};

/**
 * Fails when a resumed group request asks for a different size than the group was created with.
 */
export const requireMatchingGroupCount = (group: GenerationGroup, count: number): Result.Result<void, ValidationError> => {
  if (group.count !== count) {
    return Result.fail(ValidationError.make({ message: 'This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group.' }));
  }

  return Result.void;
};

/**
 * Fails when a request ID outside a group uses the prefix reserved for group members.
 */
export const requireUnreservedRequestId = (ref: GenerationRef): Result.Result<void, ValidationError> => {
  if (String.startsWith(GROUP_MEMBER_PREFIX)(ref.requestId)) {
    return Result.fail(ValidationError.make({ message: 'Bulk member IDs are reserved; resume submission through the original group' }));
  }

  return Result.void;
};

/**
 * Options for creating a new generation group.
 */
interface GroupCreation {
  readonly composition: Composition;
  readonly count: number;
  readonly memberIds: readonly string[];
  readonly now: DateTime.Utc;
  readonly ref: GenerationRef;
}

/**
 * Immutable membership and source snapshot for one explicitly requested group, plus the last projected
 * summary of its members.
 */
export class GenerationGroup extends Schema.Class<GenerationGroup, { readonly brand: unique symbol }>('GenerationGroup')({
  created: Schema.DateTimeUtcFromString,
  deleted_at: Schema.optional(Schema.DateTimeUtcFromString),
  draft_id: IdentifierSchema,
  id: IdentifierSchema,
  kind: Schema.tag('bulk'),
  members: Schema.Array(IdentifierSchema),
  projection: Schema.optional(Schema.Struct({ counts: GroupCountsSchema, cover_request_id: Schema.NullOr(Schema.String), status: GroupStatusSchema })),
  snapshot: Schema.optional(Composition),
  status: GroupStatusSchema,
  submitted_prompt: Schema.optional(Schema.String),
}) {
  /**
   * Number of members in the group.
   */
  get count() {
    return Array.length(this.members);
  }

  /**
   * Whether the group was deleted.
   */
  get isDeleted() {
    return this.status === 'Deleted';
  }

  /**
   * Identities of the group members in submission order.
   */
  get memberRefs() {
    return Array.map(this.members, (requestId) => {
      return GenerationRef.make({ draftId: this.draft_id, requestId });
    });
  }

  /**
   * The draft and request identity of the group itself.
   */
  get ref() {
    return GenerationRef.make({ draftId: this.draft_id, requestId: this.id });
  }

  /**
   * Creates a queued group with freshly allocated member IDs, validating the size and the composition first.
   */
  static create({ composition, count, memberIds, now, ref }: GroupCreation) {
    return Result.gen(function* () {
      yield* requireGroupCount(count);
      const input = yield* composition.generationInput();

      const memberRefs = yield* Result.all(
        Array.map(memberIds, (memberId) => {
          return requireGenerationRef(ref.draftId, `${GROUP_MEMBER_PREFIX}${memberId}`);
        }),
      );

      return GenerationGroup.make({
        created: now,
        draft_id: ref.draftId,
        id: ref.requestId,
        members: Array.map(memberRefs, Struct.get('requestId')),
        snapshot: composition,
        status: 'Queued',
        submitted_prompt: input.prompt,
      });
    });
  }

  /**
   * The tombstone of this group: identity and membership remain so members can still be cleaned up, while
   * its prompt and composition snapshot are purged.
   */
  delete(now: DateTime.Utc) {
    const { created, draft_id: draftId, id, members } = this;

    return GenerationGroup.make({ created, deleted_at: now, draft_id: draftId, id, members, status: 'Deleted' });
  }

  /**
   * The full group view: summary, per-member items, prompt and whether clients should keep polling or
   * submitting.
   */
  detail(jobs: GroupMemberJobs) {
    const summary = this.summary(jobs);

    return {
      ...summary,
      items: this.items(jobs),
      polling: {
        continue_polling: !this.isDeleted && summary.counts.active > 0,
        retry_after_seconds: Duration.toSeconds(POLL_CHECK_INTERVAL),
      },
      prompt_details: {
        source: 'submitted' as const,
        text: this.submitted_prompt ?? '',
      },
      submission_remaining: !this.isDeleted && summary.counts.queued > 0,
    };
  }

  /**
   * The card data the gallery shows, taken from the last projected summary so listing needs no member reads.
   */
  gallerySummary() {
    return this.summary();
  }

  /**
   * One entry per member with its position, status and any error; unsubmitted members show as queued.
   */
  items(jobs: GroupMemberJobs) {
    return Array.map(this.memberRefs, (ref, index) => {
      const job = Option.flatten(Array.get(jobs, index));

      return {
        draft_id: ref.draftId,
        error: memberError(job),
        index: index + 1,
        request_id: ref.requestId,
        status: memberStatus(job),
      };
    });
  }

  /**
   * The group with the summary projected from the current members, unless it is already deleted.
   */
  observe(jobs: GroupMemberJobs) {
    if (this.isDeleted) {
      return this;
    }

    return replaceFields(GenerationGroup, this, { projection: Struct.pick(this.summary(jobs), ['counts', 'cover_request_id', 'status']) });
  }

  /**
   * The composition snapshot every member is generated from; a deleted group no longer has one.
   */
  requireSnapshot() {
    return Result.fromNullishOr(this.snapshot, () => {
      return NotFoundError.make({ message: 'Generation group deleted' });
    });
  }

  /**
   * Summarises the group from the given members, or from the last projection when none are given.
   */
  summary(jobs?: GroupMemberJobs) {
    if (jobs === undefined) {
      return { ...this.memberSummary([]), ...this.projection };
    }

    return this.memberSummary(jobs);
  }

  /**
   * Summarises the group from the given members.
   */
  private memberSummary(jobs: GroupMemberJobs) {
    const items = this.items(jobs);
    const counts = countStatuses(items);

    return {
      count: this.count,
      counts,
      cover_request_id: firstReadyRequestId(items),
      created: this.created,
      draft_id: this.draft_id,
      kind: 'bulk' as const,
      prompt: this.snapshot?.prompt ?? '',
      request_id: this.id,
      resolution: this.snapshot?.resolution ?? DEFAULT_RESOLUTION,
      status: this.isDeleted ? 'Deleted' : groupStatus(counts),
    };
  }
}
