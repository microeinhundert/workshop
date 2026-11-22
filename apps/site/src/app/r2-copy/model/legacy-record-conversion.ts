import { Number, Record, Struct } from 'effect';

import type { LegacyDraft, LegacyGeneration, LegacyGenerationInput, LegacyGroup } from '#src/app/r2-copy/model/legacy-records.ts';
import { stageAnswersOf } from '#src/app/r2-copy/model/legacy-stage-answers.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import type { GenerationInput } from '#src/features/drafts/model/generation-input.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupCounts } from '#src/features/generations/model/group-counts.ts';
import { groupStatus } from '#src/features/generations/model/group-status.ts';

/**
 * A record converted to today's shape, and what the conversion could not carry over, each as one sentence for the
 * copy report.
 */
export interface Converted<Value> {
  readonly issues: readonly string[];
  readonly value: Value;
}

/**
 * The counts of a group that has no member yet.
 */
const NO_MEMBERS: GroupCounts = {
  active: 0,
  deleted: 0,
  failed: 0,
  ready: 0,
  unknown: 0,
};

/**
 * Converts a draft of the R2 layout: its choices become stage answers.
 */
export const draftFromLegacy = (draft: LegacyDraft): Converted<Composition> => {
  const { answers, issues } = stageAnswersOf(draft.choices, draft);

  return {
    issues,
    value: Composition.make({
      ...Struct.omit(draft, ['choices']),
      answers,
    }),
  };
};

/**
 * Converts the saved input of a generation of the R2 layout: its choices become stage answers.
 */
const inputFromLegacy = (input: LegacyGenerationInput): Converted<GenerationInput> => {
  const { answers, issues } = stageAnswersOf(input.choices, input);

  return {
    issues,
    value: {
      ...Struct.omit(input, ['choices']),
      answers,
    },
  };
};

/**
 * The group membership of a generation: a member of a bulk group joins that group as one image of a request for
 * several; any other generation stands alone.
 */
const membershipOf = (generation: LegacyGeneration) => {
  if (generation.batchId === undefined) {
    return {};
  }

  return {
    groupId: generation.batchId,
    origin: 'bulk' as const,
  };
};

/**
 * Converts an individual generation or its tombstone of the R2 layout: a bulk member names its group and joins it in
 * bulk, its position following from its creation time, and a saved input's choices become stage answers.
 */
export const generationFromLegacy = (generation: LegacyGeneration): Converted<Generation> => {
  const fields = {
    ...Struct.omit(generation, ['batchId', 'batchIndex', 'input']),
    ...membershipOf(generation),
  };

  if (generation.input === undefined) {
    return {
      issues: [],
      value: Generation.make(fields),
    };
  }

  const input = inputFromLegacy(generation.input);

  return {
    issues: input.issues,
    value: Generation.make({
      ...fields,
      input: input.value,
    }),
  };
};

/**
 * The member counts of a group's last projection; queued members were never submitted, so they are no members.
 */
const memberCounts = (group: LegacyGroup): GroupCounts => {
  if (group.projection === undefined) {
    return NO_MEMBERS;
  }

  return Struct.omit(group.projection.counts, ['queued']);
};

/**
 * The listing projection of a group, from its last projection of the members that were submitted, or none when it
 * was never projected.
 */
const projectionOf = (group: LegacyGroup) => {
  if (group.projection === undefined) {
    return {};
  }

  const counts = memberCounts(group);

  return {
    projection: {
      count: Number.sumAll(Record.values(counts)),
      counts,
      coverRequestId: group.projection.coverRequestId,
      status: groupStatus(counts),
    },
  };
};

/**
 * The status of a converted group: a tombstone stays deleted, any other group shows the status of its submitted
 * members.
 */
const groupStatusOf = (group: LegacyGroup) => {
  if (group.status === 'Deleted') {
    return 'Deleted';
  }

  return groupStatus(memberCounts(group));
};

/**
 * The composition of a group's source draft, converted, or none for a tombstone.
 */
const groupInputOf = (group: LegacyGroup): Converted<Partial<Pick<GenerationGroup, 'input'>>> => {
  if (group.input === undefined) {
    return {
      issues: [],
      value: {},
    };
  }

  const input = draftFromLegacy(group.input);

  return {
    issues: input.issues,
    value: {
      input: input.value,
    },
  };
};

/**
 * Converts a bulk group or its tombstone of the R2 layout into a group: it lists no members, since each member names
 * the group itself, and its projection and status count only the members that were submitted.
 */
export const groupFromLegacy = (group: LegacyGroup): Converted<GenerationGroup> => {
  const input = groupInputOf(group);

  return {
    issues: input.issues,
    value: GenerationGroup.make({
      ...Struct.omit(group, ['input', 'kind', 'members', 'projection', 'status']),
      ...projectionOf(group),
      ...input.value,
      status: groupStatusOf(group),
    }),
  };
};
