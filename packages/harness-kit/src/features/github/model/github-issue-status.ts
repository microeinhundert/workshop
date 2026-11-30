import { LookupTable } from '@studio/effect-kit';
import { Array, Function, Number, Option, pipe, Schema, String } from 'effect';

import type { IssueStatus, StatusCategory } from '#src/features/tracker/model/tracker-records.ts';

/**
 * The state of an issue on GitHub, as its REST API writes it.
 */
export const GitHubIssueStateSchema = Schema.Literals(['closed', 'open']);

/**
 * The state of an issue on GitHub.
 */
export type GitHubIssueState = typeof GitHubIssueStateSchema.Type;

/**
 * A status of the GitHub Issues tracker, as a configuration names it: an issue has it when it is in the given state
 * and carries every one of the given labels, such as `In Review` for an open issue labelled `in review`.
 */
export interface GitHubIssueStatus {
  readonly category: StatusCategory;
  readonly labels: readonly string[];
  readonly name: string;
  readonly state: GitHubIssueState;
}

/**
 * The statuses every GitHub repository has, tried after the configured ones: `Open` and `Closed`.
 */
const DEFAULT_STATUSES = LookupTable.make<GitHubIssueState, GitHubIssueStatus>({
  closed: {
    category: 'done',
    labels: [],
    name: 'Closed',
    state: 'closed',
  },
  open: {
    category: 'to_do',
    labels: [],
    name: 'Open',
    state: 'open',
  },
});

/**
 * The configured statuses, then the default ones.
 */
const allStatuses = (configured: readonly GitHubIssueStatus[]) => {
  return Array.appendAll(configured, [LookupTable.get(DEFAULT_STATUSES, 'open'), LookupTable.get(DEFAULT_STATUSES, 'closed')]);
};

/**
 * The status an issue in the given state with the given labels has: the first configured status it matches, or `Open`
 * or `Closed`.
 */
export const statusOf = (configured: readonly GitHubIssueStatus[], state: GitHubIssueState, labels: readonly string[]): IssueStatus => {
  const status = Array.findFirst(allStatuses(configured), (candidate) => {
    return (
      candidate.state === state &&
      Array.every(candidate.labels, (label) => {
        return Array.contains(labels, label);
      })
    );
  }).pipe(Option.getOrElse(Function.constant(LookupTable.get(DEFAULT_STATUSES, state))));

  return {
    category: status.category,
    name: status.name,
  };
};

/**
 * The status of the given name, configured or default.
 */
export const findStatus = (configured: readonly GitHubIssueStatus[], name: string) => {
  return Array.findFirst(allStatuses(configured), (status) => {
    return status.name === name;
  });
};

/**
 * The labels an issue carries after a transition to the given status: its labels without those of any configured
 * status, with those of the target status.
 */
export const labelsAfter = (configured: readonly GitHubIssueStatus[], target: GitHubIssueStatus, current: readonly string[]) => {
  const statusLabels = Array.flatMap(configured, (status) => {
    return status.labels;
  });

  const kept = Array.filter(current, (label) => {
    return !Array.contains(statusLabels, label);
  });

  return Array.dedupe(Array.appendAll(kept, target.labels));
};

/**
 * The issue number of a key: `12` or `#12`.
 */
export const issueNumber = (key: string): Option.Option<number> => {
  const digits = pipe(key, String.trim, String.replace(/^#/u, ''));

  if (!/^[1-9]\d*$/u.test(digits)) {
    return Option.none();
  }

  return Number.parse(digits);
};
