import { Array, type DateTime, Duration, Function, Option, type Record, Result, Schema, String } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import type { Generation } from '@/features/generations/model/generation';
import { replaceFields } from '@/shared/lib/schema-fields';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError } from '@/shared/model/errors';
import { GenerationRef, IdentifierSchema, requireGenerationRef } from '@/shared/model/identity';
import { DEFAULT_RESOLUTION, GenerationStatusSchema } from '@/shared/model/schemas';
import { type BulkCounts, BulkCountsSchema } from '@/shared/model/view-models';

/**
 * Largest group a single request may ask for, bounding paid BFL submissions per request ID.
 */
export const MAX_BULK_COUNT = 50;

/**
 * Request ID prefix reserved for group members, so they can only be submitted through their group.
 */
const BULK_MEMBER_PREFIX = 'bgi_';

/**
 * Delay suggested to clients between group status polls.
 */
const BULK_RETRY_AFTER = Duration.seconds(2);

/**
 * The summary count each member status contributes to; members not submitted yet are queued.
 */
const COUNT_CATEGORIES: Record.ReadonlyRecord<MemberStatus, keyof BulkCounts> = {
  'Content Moderated': 'failed',
  Deleted: 'deleted',
  Error: 'failed',
  Failed: 'failed',
  Generating: 'active',
  Pending: 'active',
  Queued: 'queued',
  Ready: 'ready',
  Reasoning: 'active',
  Rejected: 'failed',
  'Request Moderated': 'failed',
  Submitting: 'unknown',
  'Task not found': 'failed',
  Unknown: 'unknown',
};

/**
 * Overall statuses of a generation group.
 */
export const BulkStatusSchema = Schema.Literals(['Queued', 'Generating', 'Needs attention', 'Partial', 'Failed', 'Ready', 'Empty', 'Deleted']);

/**
 * Overall status of a generation group.
 */
type BulkStatus = typeof BulkStatusSchema.Type;

/**
 * Whether a requested group size is a whole number within the allowed range.
 */
const isBulkCount = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: MAX_BULK_COUNT, minimum: 1 })));

/**
 * Loaded member generations in group order, absent for members not submitted yet.
 */
export type BulkMembers = readonly Option.Option<Generation>[];

/**
 * The statuses a group member shows: its generation's status, or queued before it is submitted.
 */
export const MemberStatusSchema = Schema.Literals([...GenerationStatusSchema.literals, 'Queued']);

/**
 * The status a group member shows: its generation's status, or queued before it is submitted.
 */
type MemberStatus = typeof MemberStatusSchema.Type;

/**
 * Tallies member statuses into the summary counts shown for a group.
 */
const countStatuses = (items: readonly { readonly status: MemberStatus }[]): BulkCounts => {
  const categories = Array.map(items, (item) => {
    return COUNT_CATEGORIES[item.status];
  });

  /**
   * How many members fall into one summary category.
   */
  const count = (category: keyof BulkCounts) => {
    return Array.countBy(categories, (member) => {
      return member === category;
    });
  };

  return { active: count('active'), deleted: count('deleted'), failed: count('failed'), queued: count('queued'), ready: count('ready'), unknown: count('unknown') };
};

/**
 * Status of a group whose members have all settled, judged by how many succeeded and failed.
 */
const settledBulkStatus = (counts: BulkCounts): BulkStatus => {
  if (counts.failed > 0 && counts.ready > 0) {
    return 'Partial';
  }

  if (counts.failed > 0) {
    return 'Failed';
  }

  if (counts.ready > 0) {
    return 'Ready';
  }

  return 'Empty';
};

/**
 * The first ready member, whose image represents the group in the gallery, or `null` while none is ready.
 */
const firstReadyRequestId = (items: readonly { readonly request_id: string; readonly status: MemberStatus }[]) => {
  return Array.findFirst(items, (item) => {
    return item.status === 'Ready';
  }).pipe(
    Option.map((item) => {
      return item.request_id;
    }),
    Option.getOrNull,
  );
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
 * The status a member shows; members not submitted yet are queued.
 */
const memberStatus = (job: Option.Option<Generation>): MemberStatus => {
  return Option.match(job, {
    onNone: Function.constant('Queued'),
    onSome: (generation) => {
      return generation.status;
    },
  });
};

/**
 * Overall group status: work still in progress or needing attention wins over the settled outcome.
 */
const bulkStatus = (counts: BulkCounts): BulkStatus => {
  if (counts.active > 0) {
    return 'Generating';
  }

  if (counts.queued > 0) {
    return 'Queued';
  }

  if (counts.unknown > 0) {
    return 'Needs attention';
  }

  return settledBulkStatus(counts);
};

/**
 * Fails unless the requested group size is a whole number within the allowed range.
 */
export const requireBulkCount = (count: number): Result.Result<number, ValidationError> => {
  if (!isBulkCount(count)) {
    return Result.fail(ValidationError.make({ message: `Bulk count must be an integer from 1 to ${MAX_BULK_COUNT}` }));
  }

  return Result.succeed(count);
};

/**
 * Fails when a resumed group request asks for a different size than the group was created with.
 */
export const requireMatchingBulkCount = (batch: BulkGeneration, count: number): Result.Result<void, ValidationError> => {
  if (batch.count !== count) {
    return Result.fail(ValidationError.make({ message: 'This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group.' }));
  }

  return Result.void;
};

/**
 * Fails when a request ID outside a group uses the prefix reserved for group members.
 */
export const requireUnreservedRequestId = (ref: GenerationRef): Result.Result<void, ValidationError> => {
  if (String.startsWith(BULK_MEMBER_PREFIX)(ref.requestId)) {
    return Result.fail(ValidationError.make({ message: 'Bulk member IDs are reserved; resume submission through the original group' }));
  }

  return Result.void;
};

/**
 * Options for creating a new generation group.
 */
export interface BulkCreation {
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
export class BulkGeneration extends Schema.Class<BulkGeneration, { readonly brand: unique symbol }>('BulkGeneration')({
  created: Schema.DateTimeUtcFromString,
  deleted_at: Schema.optional(Schema.DateTimeUtcFromString),
  draft_id: IdentifierSchema,
  id: IdentifierSchema,
  kind: Schema.tag('bulk'),
  members: Schema.Array(IdentifierSchema),
  projection: Schema.optional(Schema.Struct({ counts: BulkCountsSchema, cover_request_id: Schema.NullOr(Schema.String), status: BulkStatusSchema })),
  snapshot: Schema.optional(Composition),
  status: BulkStatusSchema,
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
  static create({ composition, count, memberIds, now, ref }: BulkCreation) {
    return Result.gen(function* () {
      yield* requireBulkCount(count);
      const input = yield* composition.generationInput();

      const memberRefs = yield* Result.all(
        Array.map(memberIds, (memberId) => {
          return requireGenerationRef(ref.draftId, `${BULK_MEMBER_PREFIX}${memberId}`);
        }),
      );

      return BulkGeneration.make({
        created: now,
        draft_id: ref.draftId,
        id: ref.requestId,
        members: Array.map(memberRefs, (member) => {
          return member.requestId;
        }),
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

    return BulkGeneration.make({ created, deleted_at: now, draft_id: draftId, id, members, status: 'Deleted' });
  }

  /**
   * The full group view: summary, per-member items, prompt and whether clients should keep polling or
   * submitting.
   */
  detail(jobs: BulkMembers) {
    const summary = this.summary(jobs);

    return {
      ...summary,
      items: this.items(jobs),
      polling: {
        continue_polling: !this.isDeleted && summary.counts.active > 0,
        retry_after_seconds: Duration.toSeconds(BULK_RETRY_AFTER),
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
  items(jobs: BulkMembers) {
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
  observe(jobs: BulkMembers) {
    if (this.isDeleted) {
      return this;
    }

    const { counts, cover_request_id: coverRequestId, status } = this.summary(jobs);

    return replaceFields(BulkGeneration, this, { projection: { counts, cover_request_id: coverRequestId, status } });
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
  summary(jobs?: BulkMembers) {
    if (jobs === undefined) {
      return { ...this.memberSummary([]), ...this.projection };
    }

    return this.memberSummary(jobs);
  }

  /**
   * Summarises the group from the given members.
   */
  private memberSummary(jobs: BulkMembers) {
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
      status: this.isDeleted ? 'Deleted' : bulkStatus(counts),
    };
  }
}
