import { Effect, Schema } from 'effect';

import { BranchListSchema, CopiesSchema, DEFAULT_PROTECTED_BRANCHES } from '#src/features/git/model/branch-conventions.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The pull-request head gate of `push-target`: a push to a branch that carries the issue key of the one open pull
 * request for that key, but is not its head, is refused, so a worktree copy (`feat-x-2`) does not push past the pull
 * request of `feat-x`.
 *
 * - `enabled`: on unless `false`.
 * - `timeoutMillis`, `limit`: how long the forge's `pr_list` may take and how many open pull requests it asks for; an
 *   answer that fills the limit, or none in time, counts as unknown and passes.
 * - `exempt`: branch prefixes the gate leaves alone (`assets/`).
 * - `keyPattern`: the issue key, read from a branch's last path segment (its first group, or the whole match).
 */
export const PullRequestHeadSchema = Schema.Struct({
  enabled: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  exempt: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(['assets/']))),
  keyPattern: RegExpTextSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('^([A-Za-z][A-Za-z0-9]*-[0-9]+)'))),
  limit: Schema.Int.check(Schema.isGreaterThan(0)).pipe(Schema.withDecodingDefaultKey(Effect.succeed(500))),
  timeoutMillis: Schema.Int.check(Schema.isGreaterThan(0)).pipe(Schema.withDecodingDefaultKey(Effect.succeed(5000))),
});

/**
 * The options of `push-target`:
 *
 * - `protectedBranches`: the shared branches no push may write to, directly, through the branch's upstream or
 *   through `push.default=upstream`.
 * - `allowDryRun`: a `--dry-run` passes (on unless `false`).
 * - `unknownLocation`: `refuse` (the default) refuses a push that writes the current branch from a folder the guard
 *   cannot follow; `allow` lets it run.
 * - `forgeRemote`: the remote the forge's pull requests live on.
 * - `deployBranches`: globs of deploy branches, which the head gate leaves alone, beside the project's.
 * - `pullRequestHead`: {@link PullRequestHeadSchema}.
 * - `copies`: the suffixes of a branch's copies.
 */
export const PushTargetOptionsSchema = Schema.Struct({
  allowDryRun: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  copies: CopiesSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  deployBranches: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  forgeRemote: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('origin'))),
  protectedBranches: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_PROTECTED_BRANCHES))),
  pullRequestHead: PullRequestHeadSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  unknownLocation: Schema.Literals(['allow', 'refuse']).pipe(Schema.withDecodingDefaultKey(Effect.succeed('refuse'))),
});

/**
 * The decoded options of `push-target`.
 */
export type PushTargetOptions = typeof PushTargetOptionsSchema.Type;
