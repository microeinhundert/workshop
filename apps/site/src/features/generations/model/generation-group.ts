import { Array, type DateTime, Option, Result, Schema, Struct } from 'effect';

import { Composition } from '#src/features/drafts/model/composition.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { GroupCountsSchema } from '#src/features/generations/model/group-counts.ts';
import { countStatuses, groupStatus, GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { pollingGuidance } from '#src/features/generations/model/polling-policy.ts';
import { isPresentText, presentText } from '#src/shared/lib/present-text.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The members of a group in the order they were created.
 */
export type GroupMembers = readonly Generation[];

/**
 * The first ready member, whose image represents the group in the gallery, or none while none is ready.
 */
const firstReadyRequestId = (members: GroupMembers) => {
  return Array.findFirst(members, (member) => {
    return member.isReady;
  }).pipe(Option.map(Struct.get('requestId')));
};

/**
 * The error a member shows, if any: its provider error, else its status message.
 */
const memberError = (member: Generation) => {
  return Option.orElse(Option.filter(member.error, isPresentText), () => {
    return presentText(member.message);
  });
};

/**
 * Options for creating a new generation group.
 */
interface GroupCreation {
  readonly composition: Composition;
  readonly now: DateTime.Utc;
  readonly ref: GenerationRef;
}

/**
 * A group of related generations: its own identity, resolution and the composition every image it adds is generated
 * from, plus the last projected summary of its members. The group grows: its members name it by their `groupId` and
 * join as the images of a request for several or as repeats, so the group record lists none of them.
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
  kind: Schema.tag('group'),
  projection: Schema.optionalKey(
    Schema.Struct({
      count: Schema.Int,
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
   * Whether the group was deleted.
   */
  get isDeleted() {
    return this.status === 'Deleted';
  }

  /**
   * The draft and request identity of the group itself.
   */
  get ref() {
    return Struct.pick(this, GENERATION_REF_KEYS);
  }

  /**
   * Creates an empty group whose images are generated from the composition, validating the composition first.
   */
  static create({ composition, now, ref }: GroupCreation) {
    return Result.gen(function* () {
      const { layout } = yield* composition.generationInput();

      return GenerationGroup.make({
        ...ref,
        created: now,
        input: composition,
        resolution: composition.resolution,
        status: 'Empty',
        submittedPrompt: layout.toPrompt('visible'),
      });
    });
  }

  /**
   * The tombstone of this group: identity, creation and resolution remain, while its prompt and source composition
   * are purged.
   */
  delete(now: DateTime.Utc) {
    return GenerationGroup.make({
      ...Struct.pick(this, ['created', 'draftId', 'requestId', 'resolution']),
      deletedAt: now,
      status: 'Deleted',
    });
  }

  /**
   * The full group view: summary, per-member items, prompt and whether clients should keep polling.
   */
  detail(members: GroupMembers) {
    const summary = this.summary(members);

    return {
      ...summary,
      items: this.items(members),
      polling: pollingGuidance(!this.isDeleted && summary.counts.active > 0),
      promptDetails: {
        source: 'submitted' as const,
        text: this.submittedPrompt ?? '',
      },
    };
  }

  /**
   * One entry per member in creation order with its position, how it joined, its status, favorite time and any error.
   */
  items(members: GroupMembers) {
    return Array.map(members, (member, index) => {
      return {
        ...member.ref,
        ...Struct.pick(member, ['favoritedAt', 'origin', 'repeatOf', 'status']),
        error: memberError(member),
        index: index + 1,
      };
    });
  }

  /**
   * The group with the summary projected from its current members, unless it is already deleted.
   */
  observe(members: GroupMembers) {
    if (this.isDeleted) {
      return this;
    }

    return replaceFields(GenerationGroup, this, {
      projection: Struct.pick(this.summary(members), ['count', 'counts', 'coverRequestId', 'status']),
    });
  }

  /**
   * The composition every image the group adds is generated from; a deleted group no longer has one.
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
  summary(members?: GroupMembers) {
    if (members === undefined && this.projection !== undefined) {
      return Struct.assign(this.memberSummary([]), this.projection);
    }

    return this.memberSummary(members ?? []);
  }

  /**
   * Summarises the group from the given members.
   */
  private memberSummary(members: GroupMembers) {
    const counts = countStatuses(members);

    return {
      ...Struct.pick(this, ['created', 'draftId', 'input', 'kind', 'requestId', 'resolution']),
      count: Array.length(members),
      counts,
      coverRequestId: firstReadyRequestId(members),
      status: this.isDeleted ? 'Deleted' : groupStatus(counts),
    };
  }
}
