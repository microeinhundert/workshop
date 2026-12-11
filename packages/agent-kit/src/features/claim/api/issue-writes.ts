import { Array, Effect } from 'effect';

import { GitHubWriter } from '#src/shared/api/github-writer.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { decodeAnswer, decodeIssue, decodeIssueComment, type IssueRef } from '#src/shared/model/github-issue-records.ts';

/**
 * Posts a comment on an issue: the comment GitHub created, with its id and creation time.
 */
export const postComment = Effect.fn('postComment')((ref: IssueRef, body: string) => {
  return GitHubWriter.use((gitHubWriter) => {
    return gitHubWriter.write(
      {
        body: {
          body,
        },
        method: 'POST',
        path: `repos/${ref.repository}/issues/${ref.issue}/comments`,
      },
      decodeIssueComment,
    );
  });
});

/**
 * Replaces the text of a comment of the repository.
 */
export const editComment = Effect.fn('editComment')((repository: string, comment: number, body: string) => {
  return GitHubWriter.use((gitHubWriter) => {
    return gitHubWriter.write(
      {
        body: {
          body,
        },
        method: 'PATCH',
        path: `repos/${repository}/issues/comments/${comment}`,
      },
      decodeIssueComment,
    );
  });
});

/**
 * Deletes a comment of the repository.
 */
export const deleteComment = Effect.fn('deleteComment')((repository: string, comment: number) => {
  return GitHubWriter.use((gitHubWriter) => {
    return gitHubWriter.write(
      {
        body: {},
        method: 'DELETE',
        path: `repos/${repository}/issues/comments/${comment}`,
      },
      decodeAnswer,
    );
  });
});

/**
 * Puts a label on an issue, which GitHub accepts where it is on the issue already.
 */
export const addLabel = Effect.fn('addLabel')((ref: IssueRef, label: string) => {
  return GitHubWriter.use((gitHubWriter) => {
    return gitHubWriter.write(
      {
        body: {
          labels: [label],
        },
        method: 'POST',
        path: `repos/${ref.repository}/issues/${ref.issue}/labels`,
      },
      decodeAnswer,
    );
  });
});

/**
 * Takes a label off an issue where it is on it: GitHub answers 404 for a label the issue does not carry, so the issue
 * is read first.
 */
export const removeLabel = Effect.fn('removeLabel')(function* (ref: IssueRef, label: string) {
  const gitHub = yield* GitHub;
  const gitHubWriter = yield* GitHubWriter;
  const record = yield* gitHub.read(`repos/${ref.repository}/issues/${ref.issue}`, decodeIssue);

  const isLabelled = Array.some(record.labels, (present) => {
    return present.name === label;
  });

  if (isLabelled) {
    yield* gitHubWriter.write(
      {
        body: {},
        method: 'DELETE',
        path: `repos/${ref.repository}/issues/${ref.issue}/labels/${label}`,
      },
      decodeAnswer,
    );
  }
});

/**
 * Adds a user to the assignees of an issue.
 */
export const assignUser = Effect.fn('assignUser')((ref: IssueRef, login: string) => {
  return GitHubWriter.use((gitHubWriter) => {
    return gitHubWriter.write(
      {
        body: {
          assignees: [login],
        },
        method: 'POST',
        path: `repos/${ref.repository}/issues/${ref.issue}/assignees`,
      },
      decodeAnswer,
    );
  });
});
