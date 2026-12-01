import { Effect, Schema } from 'effect';

import { CopiesSchema } from '#src/features/git/model/branch-conventions.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * A state of a pull request a status follows: open as a draft, open and ready for review, or merged into the
 * repository's default branch.
 */
export const PullRequestStageSchema = Schema.Literals(['draft', 'merged_into_default', 'ready']);

/**
 * A state of a pull request a status follows.
 */
export type PullRequestStage = typeof PullRequestStageSchema.Type;

/**
 * The roles of a board, in workflow order, each with the status name it reads on the board (`null` switches it off).
 */
const RolesSchema = Schema.Array(
  Schema.Struct({
    role: Schema.NonEmptyString,
    status: Schema.NullOr(Schema.String),
  }),
);

/**
 * The options of the status-follows-PR check (P15), as a configuration writes them:
 *
 * - `roles`: the board's roles in workflow order, such as `[{ "role": "pre_work", "status": "Next up" }, { "role":
 *   "in_flight", "status": "In Progress" }, { "role": "first_review", "status": "In Review" }, { "role": "deploy_queue",
 *   "status": "Deploying" }]`; `projects` gives a tracker project roles of its own (`{ "OPS": { "roles": [] } }` holds
 *   it to nothing).
 * - `map`: the role each pull request stage asks of its issue (default draft → `in_flight`, ready → `first_review`,
 *   merged into the default branch → `deploy_queue`).
 * - `regressFrom`: the roles an issue moves back from when its pull request moves back, by the role asked (default
 *   `{ "in_flight": ["first_review"] }`: a pull request back in draft takes its issue back in flight).
 * - `branchKey`: the pattern whose first group is the branch's issue key, read in capitals (default
 *   `^[^/]+/([a-z]+-[0-9]+)`); `skipBranches`: patterns of branches never judged (default `^epic/`).
 * - `transitionHint`: the fix that moves an issue, with `{key}` and `{status}` in place (default the command that moves
 *   it, `harness-kit tracker transition {key} "{status}"`).
 * - `copies`: how a worktree's copy of a branch is named, so `feature/t-1-x-2` answers for `feature/t-1-x`.
 */
export const StatusSyncOptionsSchema = Schema.Struct({
  branchKey: RegExpTextSchema.annotate({
    description: "The pattern whose first group is the branch's issue key, read in capitals.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('^[^/]+/([a-z]+-[0-9]+)'))),
  copies: CopiesSchema.annotate({
    description: "How a worktree's copy of a branch is named, so `feature/t-1-x-2` answers for `feature/t-1-x`.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  map: Schema.Array(
    Schema.Struct({
      pr: PullRequestStageSchema,
      role: Schema.String,
    }),
  )
    .annotate({
      description: 'The role each pull request stage asks of its issue.',
    })
    .pipe(
      Schema.withDecodingDefaultKey(
        Effect.succeed([
          {
            pr: PullRequestStageSchema.make('draft'),
            role: 'in_flight',
          },
          {
            pr: PullRequestStageSchema.make('ready'),
            role: 'first_review',
          },
          {
            pr: PullRequestStageSchema.make('merged_into_default'),
            role: 'deploy_queue',
          },
        ]),
      ),
    ),
  projects: Schema.Record(
    Schema.String,
    Schema.Struct({
      roles: RolesSchema,
    }),
  )
    .annotate({
      description: 'Roles of their own for single tracker projects, by key prefix (`{ "OPS": { "roles": [] } }` holds a project to nothing).',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  regressFrom: Schema.Record(Schema.String, Schema.Array(Schema.String))
    .annotate({
      description: 'The roles an issue moves back from when its pull request moves back, by the role asked.',
    })
    .pipe(
      Schema.withDecodingDefaultKey(
        Effect.succeed({
          in_flight: ['first_review'],
        }),
      ),
    ),
  roles: RolesSchema.annotate({
    description: 'The board\'s roles in workflow order, each `{ role, status }`, such as `{ "role": "in_flight", "status": "In Progress" }`.',
  }),
  skipBranches: Schema.Array(RegExpTextSchema)
    .annotate({
      description: 'Patterns of branches never judged.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['^epic/']))),
  transitionHint: Schema.NonEmptyString.annotate({
    description: 'The fix that moves an issue, with `{key}` and `{status}` in place.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('harness-kit tracker transition {key} "{status}"'))),
});

/**
 * The options of the status-follows-PR check.
 */
export type StatusSyncOptions = typeof StatusSyncOptionsSchema.Type;
