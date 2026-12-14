import { Array, Schema } from 'effect';

import { type GenerationPhase, generationPhase, type GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import type { GroupCounts } from '#src/features/generations/model/group-counts.ts';

/**
 * Overall statuses of a generation group.
 */
export const GroupStatusSchema = Schema.Literals(['Generating', 'Needs attention', 'Partial', 'Failed', 'Ready', 'Empty', 'Deleted']);

/**
 * Overall status of a generation group.
 */
type GroupStatus = typeof GroupStatusSchema.Type;

/**
 * Status of a generation group member.
 */
type MemberStatus = typeof GenerationStatusSchema.Type;

/**
 * Tallies member statuses into the summary counts shown for a group.
 */
export const countStatuses = (
  items: readonly {
    readonly status: MemberStatus;
  }[],
): GroupCounts => {
  const categories = Array.map(items, (item) => {
    return generationPhase(item.status);
  });

  /**
   * How many members fall into one summary category.
   */
  const count = (category: GenerationPhase) => {
    return Array.countBy(categories, (member) => {
      return member === category;
    });
  };

  return {
    active: count('active'),
    deleted: count('deleted'),
    failed: count('failed'),
    ready: count('ready'),
    unknown: count('unknown'),
  };
};

/**
 * Status of a group whose members have all settled, judged by how many succeeded and failed.
 */
const settledGroupStatus = (counts: GroupCounts): GroupStatus => {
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
 * Overall group status: work still in progress or needing attention wins over the settled outcome.
 */
export const groupStatus = (counts: GroupCounts): GroupStatus => {
  if (counts.active > 0) {
    return 'Generating';
  }

  if (counts.unknown > 0) {
    return 'Needs attention';
  }

  return settledGroupStatus(counts);
};
