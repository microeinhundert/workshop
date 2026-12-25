import { filledPlaceholders } from '@microeinhundert/kit-foundation';
import { Array, Function, Match, Option, Predicate } from 'effect';

import type { Gap } from '#src/features/tracker-fields/model/required-fields.ts';
import type { TrackerFieldsOptions } from '#src/features/tracker-fields/model/tracker-fields-options.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import type { IssueDetails, Sprint } from '#src/features/tracker/model/tracker-records.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The fix text per field the options give.
 */
export type FieldHints = NonNullable<TrackerFieldsOptions['hints']>;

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
 * The fix text of a gap the options give, with the issue's facts in place; none when they give none.
 */
const fieldHint = (found: IssueGaps, gap: Gap, hints: FieldHints) => {
  const { key } = found.issue;

  return Option.map(Option.fromUndefinedOr(hints[gap]), (text) => {
    return filledPlaceholders(text, {
      key,
      project: issueKeyProject(key),
      sprint: Option.match(found.activeSprint, {
        onNone: Function.constant(''),
        onSome: ({ name }) => {
          return name;
        },
      }),
      sprintId: Option.match(found.activeSprint, {
        onNone: Function.constant(''),
        onSome: ({ id }) => {
          return `${id}`;
        },
      }),
    });
  });
};

/**
 * The kit's own fix of one gap of an issue.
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
 * The fix of one gap: the options' text for the field, after the kit's statement of what is missing, else the kit's
 * own.
 */
const gapLine = (found: IssueGaps, gap: Gap, hints: FieldHints) => {
  return Option.match(fieldHint(found, gap, hints), {
    onNone: () => {
      return gapFix(found, gap);
    },
    onSome: (text) => {
      return `no ${gap} → ${text}`;
    },
  });
};

/**
 * An issue's gaps with the tracker's own names in them, its key and its sprint's, as a line shows them.
 */
const shownGaps = (found: IssueGaps): IssueGaps => {
  return {
    ...found,
    activeSprint: Option.map(found.activeSprint, (sprint) => {
      return {
        ...sprint,
        name: shownName(sprint.name),
      };
    }),
    issue: {
      ...found.issue,
      key: shownName(found.issue.key),
    },
  };
};

/**
 * The fix of the issues a write left incomplete: a line per gap, and what to do instead; `custom` when an option wrote
 * a line, which the entry-level `hint` then leaves alone.
 */
export const gapFixes = (incomplete: readonly IssueGaps[], hints: FieldHints = {}) => {
  const lines = Array.flatMap(incomplete, (one) => {
    const found = shownGaps(one);

    return Array.map(found.gaps, (gap) => {
      return `  ${found.issue.key}: ${gapLine(found, gap, hints)}`;
    });
  });

  const custom = Array.some(incomplete, (found) => {
    return Array.some(found.gaps, (gap) => {
      return Predicate.isNotUndefined(hints[gap]);
    });
  });

  return {
    custom,
    text: `${Array.join(lines, '\n')}\nFill them in, or move the issue back off the board.`,
  };
};
