// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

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
    role: Schema.NonEmptyString.annotate({
      description: "The role's name, which `map` and `regressFrom` refer to.",
      examples: ['in_flight'],
    }),
    status: Schema.NullOr(
      Schema.String.annotate({
        examples: ['In Progress'],
      }),
    ).annotate({
      description: 'The status name the role reads on the board; `null` switches the role off.',
    }),
  }),
);

/**
 * The fix that moves an issue when the options give no `transitionHint`.
 */
export const DEFAULT_TRANSITION_HINT = 'harness-kit tracker transition {key} "{status}"';

/**
 * The options of the status-follows-PR check (P15), as a configuration writes them. Each option's meaning and default
 * are on the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`)
 * and the docs site's option tables render.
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
      pr: PullRequestStageSchema.annotate({
        description: 'The state of the pull request: `draft`, `ready`, or `merged_into_default`.',
      }),
      role: Schema.String.annotate({
        description: 'The role the issue of a pull request in that state is asked to have.',
        examples: ['in_flight'],
      }),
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
      roles: RolesSchema.annotate({
        description: "The project's roles in workflow order, each `{ role, status }`; an empty list holds the project to nothing.",
      }),
    }),
  )
    .annotate({
      description: 'Roles of their own for single tracker projects, by key prefix (`{ "OPS": { "roles": [] } }` holds a project to nothing).',
      examples: [
        {
          OPS: {
            roles: [],
          },
        },
      ],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  regressFrom: Schema.Record(
    Schema.String,
    Schema.Array(
      Schema.String.annotate({
        examples: ['first_review'],
      }),
    ),
  )
    .annotate({
      description: 'The roles an issue moves back from when its pull request moves back, by the role asked.',
      examples: [
        {
          in_flight: ['first_review'],
        },
      ],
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
  skipBranches: Schema.Array(
    RegExpTextSchema.annotate({
      examples: [RegExpTextSchema.make('^epic/')],
    }),
  )
    .annotate({
      description: 'Patterns of branches never judged.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['^epic/']))),
  transitionHint: Schema.NonEmptyString.annotate({
    description: 'The fix that moves an issue, with `{key}` and `{status}` in place.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_TRANSITION_HINT))),
});

/**
 * The options of the status-follows-PR check.
 */
export type StatusSyncOptions = typeof StatusSyncOptionsSchema.Type;
