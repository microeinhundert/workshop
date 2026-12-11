import { Array, Order } from 'effect';

/**
 * A comment of the fake issue.
 */
export interface FakeComment {
  readonly body: string;
  readonly createdAt: number;
  readonly id: number;
  readonly login: null | string;
}

/**
 * What the fake issue holds: its assignees, comments and labels, and the id GitHub gives the next comment.
 */
export interface FakeIssue {
  readonly assignees: readonly string[];
  readonly comments: readonly FakeComment[];
  readonly labels: readonly string[];
  readonly nextId: number;
  readonly state: 'closed' | 'open';
}

/**
 * An issue with no comment, label or assignee, whose first comment gets the id 100.
 */
export const EMPTY_ISSUE: FakeIssue = {
  assignees: [],
  comments: [],
  labels: [],
  nextId: 100,
  state: 'open',
};

/**
 * Orders comments by id.
 */
const byId = Order.mapInput(Order.Number, (comment: FakeComment) => {
  return comment.id;
});

/**
 * The issue with a comment more, which gets the next id: ids only grow.
 */
export const withComment = (issue: FakeIssue, comment: Omit<FakeComment, 'id'>): FakeIssue => {
  return {
    ...issue,
    comments: Array.sort(
      Array.append(issue.comments, {
        ...comment,
        id: issue.nextId,
      }),
      byId,
    ),
    nextId: issue.nextId + 1,
  };
};

/**
 * The issue with the text of a comment replaced.
 */
export const withEditedComment = (issue: FakeIssue, id: number, body: string): FakeIssue => {
  return {
    ...issue,
    comments: Array.map(issue.comments, (comment) => {
      if (comment.id !== id) {
        return comment;
      }

      return {
        ...comment,
        body,
      };
    }),
  };
};

/**
 * The issue without a comment.
 */
export const withoutComment = (issue: FakeIssue, id: number): FakeIssue => {
  return {
    ...issue,
    comments: Array.filter(issue.comments, (comment) => {
      return comment.id !== id;
    }),
  };
};

/**
 * The issue with labels more, those it carries already not twice.
 */
export const withLabels = (issue: FakeIssue, labels: readonly string[]): FakeIssue => {
  return {
    ...issue,
    labels: Array.dedupe([...issue.labels, ...labels]),
  };
};

/**
 * The issue without a label.
 */
export const withoutLabel = (issue: FakeIssue, label: string): FakeIssue => {
  return {
    ...issue,
    labels: Array.filter(issue.labels, (present) => {
      return present !== label;
    }),
  };
};

/**
 * The issue with assignees more, those it has already not twice.
 */
export const withAssignees = (issue: FakeIssue, logins: readonly string[]): FakeIssue => {
  return {
    ...issue,
    assignees: Array.dedupe([...issue.assignees, ...logins]),
  };
};

/**
 * The issue closed.
 */
export const closed = (issue: FakeIssue): FakeIssue => {
  return {
    ...issue,
    state: 'closed',
  };
};
