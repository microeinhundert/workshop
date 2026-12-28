import { Array, Data, Function, Match, Option, pipe, Record, String } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import type { PullRequestStage, StatusSyncOptions } from '#src/features/status-sync/model/status-sync-options.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import type { IssueStatus } from '#src/features/tracker/model/tracker-records.ts';
import { codeSpan, shownName } from '#src/shared/model/printed-text.ts';
import { checkedRegExp } from '#src/shared/model/regexp-text.ts';

/**
 * A role of a board with the status it reads and its place in the workflow, from 1.
 */
interface BoardRole {
  readonly rank: number;
  readonly role: string;
  readonly status: string;
}

/**
 * The roles of a board: those switched on, and how many it has, switched off or not.
 */
interface Board {
  readonly count: number;
  readonly roles: readonly BoardRole[];
}

/**
 * Where a status stands among a board's roles: at a role that reads it, or, read from its category, at a rank (0 for a
 * status not started, after every role for a done one).
 */
type Standing = Data.TaggedEnum<{
  readonly AtRank: {
    readonly rank: number;
  };
  readonly AtRole: {
    readonly role: BoardRole;
  };
}>;

/**
 * Builds and matches where a status stands.
 */
const Standing = Data.taggedEnum<Standing>();

/**
 * An issue whose status lags behind its pull request: the request and its stage, the issue's key and status, and the
 * role and status it belongs in.
 */
export interface OwedStatus {
  readonly expected: BoardRole;
  readonly key: string;
  readonly pullRequest: PullRequest;
  readonly stage: PullRequestStage;
  readonly status: IssueStatus;
}

/**
 * An issue's status beside the stage of its pull request.
 */
export interface IssueStage {
  readonly key: string;
  readonly stage: PullRequestStage;
  readonly status: IssueStatus;
}

/**
 * The issue key a branch names, in capitals: the first group of `branchKey`; none for a branch `skipBranches` lists.
 */
export const branchIssueKey = (branch: string, options: StatusSyncOptions): Option.Option<string> => {
  const skipped = Array.some(options.skipBranches, (pattern) => {
    return checkedRegExp(pattern).test(branch);
  });

  if (skipped) {
    return Option.none();
  }

  return pipe(checkedRegExp(options.branchKey).exec(branch)?.[1], Option.fromNullishOr, Option.map(String.toUpperCase));
};

/**
 * The stage of a pull request a status follows; none for a closed one or one merged elsewhere, such as into an epic
 * branch.
 */
export const pullRequestStage = (pullRequest: PullRequest, defaultBranch: string): Option.Option<PullRequestStage> => {
  return Match.value(pullRequest.state).pipe(
    Match.when('open', () => {
      return Option.some<PullRequestStage>(pullRequest.draft ? 'draft' : 'ready');
    }),
    Match.when('merged', () => {
      return Option.liftPredicate<PullRequestStage>('merged_into_default', () => {
        return pullRequest.base === defaultBranch;
      });
    }),
    Match.when('closed', Option.none<PullRequestStage>),
    Match.exhaustive,
  );
};

/**
 * The board an issue key's project uses: its roles in order, the ones switched off left out but counted.
 */
const boardOf = (key: string, options: StatusSyncOptions): Board => {
  const roles = pipe(
    Record.get(options.projects, issueKeyProject(key)),
    Option.match({
      onNone: Function.constant(options.roles),
      onSome: (board) => {
        return board.roles;
      },
    }),
  );

  const named = Array.map(roles, (entry, index) => {
    return Option.map(Option.fromNullishOr(entry.status), (name): BoardRole => {
      return {
        rank: index + 1,
        role: entry.role,
        status: name,
      };
    });
  });

  return {
    count: roles.length,
    roles: Array.getSomes(named),
  };
};

/**
 * Where a status no role names stands, by its category: before every role when not started, after every role when
 * done; none in progress.
 */
const categoryStanding = (status: IssueStatus, board: Board) => {
  const rank = Match.value(status.category).pipe(Match.when('to_do', Function.constant(Option.some(0))), Match.when('done', Function.constant(Option.some(board.count + 1))), Match.when('in_progress', Option.none<number>), Match.exhaustive);

  return Option.map(rank, (found) => {
    return Standing.AtRank({
      rank: found,
    });
  });
};

/**
 * Where a status stands among the roles; none for a status in progress that no role names.
 */
const standingOf = (status: IssueStatus, board: Board): Option.Option<Standing> => {
  const named = Array.findFirst(board.roles, (role) => {
    return String.toLowerCase(role.status) === String.toLowerCase(status.name);
  });

  return Option.orElse(
    Option.map(named, (role) => {
      return Standing.AtRole({
        role,
      });
    }),
    () => {
      return categoryStanding(status, board);
    },
  );
};

/**
 * The rank a standing is at.
 */
const rankOf = Standing.$match({
  AtRank: ({ rank }) => {
    return rank;
  },
  AtRole: ({ role }) => {
    return role.rank;
  },
});

/**
 * Whether a standing is a role the asked role takes an issue back from, as `regressFrom` lists.
 */
const isRegressed = (standing: Standing, wanted: BoardRole, options: StatusSyncOptions) => {
  const from = Option.getOrElse(Record.get(options.regressFrom, wanted.role), Array.empty<string>);

  return Standing.$match(standing, {
    AtRank: Function.constFalse,
    AtRole: ({ role }) => {
      return Array.contains(from, role.role);
    },
  });
};

/**
 * The role a pull request's stage asks of its issue on a board, if the board names it.
 */
const expectedRole = (stage: PullRequestStage, board: Board, options: StatusSyncOptions) => {
  return pipe(
    Array.findFirst(options.map, (entry) => {
      return entry.pr === stage;
    }),
    Option.flatMap((entry) => {
      return Array.findFirst(board.roles, (role) => {
        return role.role === entry.role;
      });
    }),
  );
};

/**
 * The role an issue owes its pull request: the one the request's stage asks for, when the issue's status stands before
 * it or is a role `regressFrom` takes it back from; none when its board does not name the role (switched off or not
 * configured), or its status is in progress under no role.
 */
export const owedRole = (issue: IssueStage, options: StatusSyncOptions): Option.Option<BoardRole> => {
  const board = boardOf(issue.key, options);

  return Option.flatMap(expectedRole(issue.stage, board, options), (wanted) => {
    return Option.flatMap(standingOf(issue.status, board), (standing) => {
      const behind = rankOf(standing) < wanted.rank;

      return Option.liftPredicate(wanted, () => {
        return behind || isRegressed(standing, wanted, options);
      });
    });
  });
};

/**
 * How a pull request's stage reads in a message.
 */
const stageText = (owed: OwedStatus) => {
  return Match.value(owed.stage).pipe(
    Match.when('draft', Function.constant('is open as a draft')),
    Match.when('ready', Function.constant('is open and ready for review')),
    Match.when('merged_into_default', () => {
      return `is merged into ${codeSpan(owed.pullRequest.base)}`;
    }),
    Match.exhaustive,
  );
};

/**
 * The reason a lagging issue gives.
 */
export const owedStatusReason = (owed: OwedStatus) => {
  return `Pull request #${owed.pullRequest.number} ${stageText(owed)}, and ${shownName(owed.key)} still reads ${codeSpan(owed.status.name)}; it belongs in the ${owed.expected.role} role, \`${owed.expected.status}\`.`;
};

/**
 * The fix of a lagging issue: the configured transition hint with its key and status.
 */
export const owedStatusFix = (options: StatusSyncOptions) => {
  return (owed: OwedStatus) => {
    return pipe(options.transitionHint, String.replaceAll('{key}', shownName(owed.key)), String.replaceAll('{status}', owed.expected.status));
  };
};

/**
 * The state a lagging issue blocks once on: its key, the status it belongs in and the one it reads.
 */
export const owedStatusState = (owed: OwedStatus) => {
  return `${owed.key}|${owed.expected.status}|${owed.status.name}`;
};
