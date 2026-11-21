import { Array, type DateTime, Option, Result, Schema, Struct } from 'effect';

import { Composition } from '#src/features/drafts/model/composition.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { GroupCountsSchema } from '#src/features/generations/model/group-counts.ts';
import { GROUP_MEMBER_PREFIX, requireGroupCount } from '#src/features/generations/model/group-request.ts';
import { countStatuses, groupStatus, GroupStatusSchema, type MemberStatus, memberStatus } from '#src/features/generations/model/group-status.ts';
import { pollingGuidance } from '#src/features/generations/model/polling-policy.ts';
import { isPresentText, presentText } from '#src/shared/lib/present-text.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema, IdentifierSchema, requireGenerationRef } from '#src/shared/model/identifiers.ts';
import { NotFoundError, ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Loaded member generations in group order, absent for members not submitted yet.
 */
export type GroupMemberJobs = readonly Option.Option<Generation>[];

/**
 * The first ready member, whose image represents the group in the gallery, or none while none is ready.
 */
const firstReadyRequestId = (
  items: readonly {
    readonly requestId: string;
    readonly status: MemberStatus;
  }[],
) => {
  return Array.findFirst(items, (item) => {
    return item.status === 'Ready';
  }).pipe(Option.map(Struct.get('requestId')));
};

/**
 * The error a member shows, if any: its provider error, else its status message.
 */
const memberError = (job: Option.Option<Generation>) => {
  return job.pipe(
    Option.flatMap((generation) => {
      return Option.orElse(Option.filter(generation.error, isPresentText), () => {
        return presentText(generation.message);
      });
    }),
  );
};

/**
 * The favorite time a member shows, when it is a favorite.
 */
const memberFavorite = (job: Option.Option<Generation>) => {
  return Option.match(job, {
    onNone: () => {
      return {};
    },
    onSome: (generation) => {
      return Struct.pick(generation, ['favoritedAt']);
    },
  });
};

/**
 * Fails when a resumed group request asks for a different size than the group was created with.
 */
export const requireMatchingGroupCount = (group: GenerationGroup, count: number): Result.Result<void, ValidationError> => {
  if (group.count !== count) {
    return Result.fail(
      ValidationError.make({
        message: 'This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group.',
      }),
    );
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
 * Immutable membership, resolution and source composition for one explicitly requested group, plus the last
 * projected summary of its members.
 */
export class GenerationGroup extends Schema.Class<
  GenerationGroup,
  {
    readonly brand: unique symbol;
  }
>('GenerationGroup')({
  ...GenerationRefSchema.fields,
  created: Schema.DateTimeUtcFromString,
  deletedAt: Schema.optionalKey(Schema.DateTimeUtcFromString),
  input: Schema.optionalKey(Composition),
  kind: Schema.tag('bulk'),
  members: Schema.Array(IdentifierSchema),
  projection: Schema.optionalKey(
    Schema.Struct({
      counts: GroupCountsSchema,
      coverRequestId: Schema.OptionFromOptionalKey(Schema.String),
      status: GroupStatusSchema,
    }),
  ),
  resolution: ResolutionSchema,
  status: GroupStatusSchema,
  submittedPrompt: Schema.optionalKey(Schema.String),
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
      return GenerationRefSchema.make({
        draftId: this.draftId,
        requestId,
      });
    });
  }

  /**
   * The draft and request identity of the group itself.
   */
  get ref() {
    return Struct.pick(this, GENERATION_REF_KEYS);
  }

  /**
   * Creates a queued group with freshly allocated member IDs, validating the size and the composition first.
   */
  static create({ composition, count, memberIds, now, ref }: GroupCreation) {
    return Result.gen(function* () {
      yield* requireGroupCount(count);
      const { layout } = yield* composition.generationInput();
      const prompt = layout.toPrompt('visible');

      const memberRefs = yield* Result.all(
        Array.map(memberIds, (memberId) => {
          return requireGenerationRef({
            draftId: ref.draftId,
            requestId: `${GROUP_MEMBER_PREFIX}${memberId}`,
          });
        }),
      );

      return GenerationGroup.make({
        ...ref,
        created: now,
        input: composition,
        members: Array.map(memberRefs, Struct.get('requestId')),
        resolution: composition.resolution,
        status: 'Queued',
        submittedPrompt: prompt,
      });
    });
  }

  /**
   * The tombstone of this group: identity, membership and resolution remain so members can still be cleaned up,
   * while its prompt and source composition are purged.
   */
  delete(now: DateTime.Utc) {
    return GenerationGroup.make({
      ...Struct.pick(this, ['created', 'draftId', 'members', 'requestId', 'resolution']),
      deletedAt: now,
      status: 'Deleted',
    });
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
      polling: pollingGuidance(!this.isDeleted && summary.counts.active > 0),
      promptDetails: {
        source: 'submitted' as const,
        text: this.submittedPrompt ?? '',
      },
      submissionRemaining: !this.isDeleted && summary.counts.queued > 0,
    };
  }

  /**
   * One entry per member with its position, status, favorite time and any error; unsubmitted members show as queued.
   */
  items(jobs: GroupMemberJobs) {
    return Array.map(this.memberRefs, (ref, index) => {
      const job = Option.flatten(Array.get(jobs, index));

      return {
        ...ref,
        ...memberFavorite(job),
        error: memberError(job),
        index: index + 1,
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

    return replaceFields(GenerationGroup, this, {
      projection: Struct.pick(this.summary(jobs), ['counts', 'coverRequestId', 'status']),
    });
  }

  /**
   * The composition every member is generated from; a deleted group no longer has one.
   */
  requireInput() {
    return Result.fromNullishOr(this.input, () => {
      return NotFoundError.make({
        message: 'Generation group deleted',
      });
    });
  }

  /**
   * Summarises the group from the given members, or from the last projection when none are given, as the card the
   * gallery and the draft's history show for it.
   */
  summary(jobs?: GroupMemberJobs) {
    if (jobs === undefined) {
      return {
        ...this.memberSummary([]),
        ...this.projection,
      };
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
      ...Struct.pick(this, ['created', 'draftId', 'input', 'kind', 'requestId', 'resolution']),
      count: this.count,
      counts,
      coverRequestId: firstReadyRequestId(items),
      status: this.isDeleted ? 'Deleted' : groupStatus(counts),
    };
  }
}
