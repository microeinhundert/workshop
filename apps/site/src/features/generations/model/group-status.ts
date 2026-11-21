import { Array, Function, Option, type Record, Schema, Struct } from 'effect';

import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupCounts } from '#src/features/generations/model/group-counts.ts';

/**
 * Overall statuses of a generation group.
 */
export const GroupStatusSchema = Schema.Literals(['Queued', 'Generating', 'Needs attention', 'Partial', 'Failed', 'Ready', 'Empty', 'Deleted']);

/**
 * Overall status of a generation group.
 */
type GroupStatus = typeof GroupStatusSchema.Type;

/**
 * The statuses a group member shows: its generation's status, or queued before it is submitted.
 */
export const MemberStatusSchema = Schema.Literals([...GenerationStatusSchema.literals, 'Queued']);

/**
 * The status a group member shows: its generation's status, or queued before it is submitted.
 */
export type MemberStatus = typeof MemberStatusSchema.Type;

/**
 * The summary count each member status contributes to; members not submitted yet are queued.
 */
const COUNT_CATEGORIES: Record.ReadonlyRecord<MemberStatus, keyof GroupCounts> = {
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
 * The status a member shows; members not submitted yet are queued.
 */
export const memberStatus = (job: Option.Option<Generation>): MemberStatus => {
  return Option.match(job, {
    onNone: Function.constant('Queued'),
    onSome: Struct.get('status'),
  });
};

/**
 * Tallies member statuses into the summary counts shown for a group.
 */
export const countStatuses = (
  items: readonly {
    readonly status: MemberStatus;
  }[],
): GroupCounts => {
  const categories = Array.map(items, (item) => {
    return COUNT_CATEGORIES[item.status];
  });

  /**
   * How many members fall into one summary category.
   */
  const count = (category: keyof GroupCounts) => {
    return Array.countBy(categories, (member) => {
      return member === category;
    });
  };

  return {
    active: count('active'),
    deleted: count('deleted'),
    failed: count('failed'),
    queued: count('queued'),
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

  if (counts.queued > 0) {
    return 'Queued';
  }

  if (counts.unknown > 0) {
    return 'Needs attention';
  }

  return settledGroupStatus(counts);
};
