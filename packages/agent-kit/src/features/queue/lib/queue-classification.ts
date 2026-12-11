import { Array, Order, pipe, Predicate } from 'effect';

import type { QueueEntry } from '#src/features/queue/model/queue-records.ts';
import { hasLabel, type Issue } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL, NEEDS_INFO_LABEL, NEEDS_TRIAGE_LABEL, PRIORITY_LABEL, READY_FOR_AGENT_LABEL, READY_FOR_HUMAN_LABEL, WONTFIX_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * The list of the queue an issue belongs to, `left` for an issue that is on none.
 */
export type QueueList = 'inProgress' | 'left' | 'ready' | 'untriaged' | 'waitingForOwner';

/**
 * Whether the owner filed the issue by hand: the owner is its author and no GitHub App filed it for them.
 */
export const isFiledByOwner = (issue: Issue, owner: string) => {
  return issue.user?.login === owner && Predicate.isNullish(issue.performed_via_github_app);
};

/**
 * Whether an issue nobody triaged is for the queue: the owner filed it by hand or it carries `needs-triage`, and the
 * owner did not keep it (assigned) or close it for good (`wontfix`).
 */
const isUntriaged = (issue: Issue, owner: string) => {
  const isKept = Array.some(issue.assignees, (assignee) => {
    return assignee.login === owner;
  });

  if (isKept || hasLabel(issue, WONTFIX_LABEL)) {
    return false;
  }

  return isFiledByOwner(issue, owner) || hasLabel(issue, NEEDS_TRIAGE_LABEL);
};

/**
 * The list an issue belongs to, each issue in one list at most, checked in this order: waiting for the owner, in
 * progress, ready, untriaged.
 */
export const classifyIssue = (issue: Issue, owner: string): QueueList => {
  if (hasLabel(issue, READY_FOR_HUMAN_LABEL) || hasLabel(issue, NEEDS_INFO_LABEL)) {
    return 'waitingForOwner';
  }

  if (hasLabel(issue, IN_PROGRESS_LABEL)) {
    return 'inProgress';
  }

  if (hasLabel(issue, READY_FOR_AGENT_LABEL)) {
    return 'ready';
  }

  if (isUntriaged(issue, owner)) {
    return 'untriaged';
  }

  return 'left';
};

/**
 * The entry of an issue in a list of the queue.
 */
export const entryOf = (issue: Issue, owner: string): QueueEntry => {
  return {
    byOwner: isFiledByOwner(issue, owner),
    labels: Array.map(issue.labels, (label) => {
      return label.name;
    }),
    number: issue.number,
    priority: hasLabel(issue, PRIORITY_LABEL),
    title: issue.title,
  };
};

/**
 * The order within a list: issues with the label `priority` first, then the owner's hand-filed issues before the
 * agent's, then by number, ascending.
 */
export const entryOrder: Order.Order<QueueEntry> = pipe(
  Order.mapInput(Order.flip(Order.Boolean), (entry: QueueEntry) => {
    return entry.priority;
  }),
  Order.combine(
    Order.mapInput(Order.flip(Order.Boolean), (entry: QueueEntry) => {
      return entry.byOwner;
    }),
  ),
  Order.combine(
    Order.mapInput(Order.Number, (entry: QueueEntry) => {
      return entry.number;
    }),
  ),
);
