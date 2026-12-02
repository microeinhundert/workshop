import { Array, Match, Option } from 'effect';

import type { Gap } from '#src/features/tracker-fields/model/required-fields.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import type { IssueDetails, Sprint } from '#src/features/tracker/model/tracker-records.ts';

/**
 * An issue with the fields it lacks, and, when it lacks a sprint, the active sprint of its project (none when the
 * project has none open).
 */
export interface IssueGaps {
  readonly activeSprint: Option.Option<Sprint>;
  readonly gaps: readonly Gap[];
  readonly issue: IssueDetails;
}

/**
 * The fix of one gap of an issue.
 */
const gapFix = (found: IssueGaps, gap: Gap) => {
  const { key } = found.issue;

  return Match.value(gap).pipe(
    Match.when('owner', () => {
      return `no owner → assign ${key} to the person who works on it`;
    }),
    Match.when('description', () => {
      return `no description → write what ${key} is about into its description`;
    }),
    Match.when('estimate', () => {
      return `no estimate → set the estimate of ${key}`;
    }),
    Match.when('sprint', () => {
      return Option.match(found.activeSprint, {
        onNone: () => {
          return `no sprint → ${issueKeyProject(key)} has no open sprint: move ${key} back off the board`;
        },
        onSome: (sprint) => {
          return `no sprint → put ${key} into the active sprint ${sprint.name} (${sprint.id})`;
        },
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The fix of the issues a write left incomplete: a line per gap, and what to do instead.
 */
export const gapFixes = (incomplete: readonly IssueGaps[]) => {
  const lines = Array.flatMap(incomplete, (found) => {
    return Array.map(found.gaps, (gap) => {
      return `  ${found.issue.key}: ${gapFix(found, gap)}`;
    });
  });

  return `${Array.join(lines, '\n')}\nFill them in, or move the issue back off the board.`;
};
