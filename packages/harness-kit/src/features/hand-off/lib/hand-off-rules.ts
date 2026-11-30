import { Effect, Schema } from 'effect';

import type { ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import type { GitReads } from '#src/features/git/api/git-reads.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import { pullRequestRun } from '#src/features/pull-request/lib/pull-request-checks.ts';
import { PullRequestOptionsSchema } from '#src/features/pull-request/model/pull-request-options.ts';
import { judgeReferences } from '#src/features/references/lib/references-check.ts';
import { ReferencesOptionsSchema } from '#src/features/references/model/references-options.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { statusSyncRun } from '#src/features/status-sync/lib/status-sync.ts';
import { StatusSyncOptionsSchema } from '#src/features/status-sync/model/status-sync-options.ts';
import { trackerFieldsRun } from '#src/features/tracker-fields/lib/tracker-fields.ts';
import { TrackerFieldsOptionsSchema } from '#src/features/tracker-fields/model/required-fields.ts';

/**
 * The name of a hand-off check's constructor.
 */
export type HandOffName = 'pull-request' | 'references' | 'status-sync' | 'tracker-fields';

/**
 * A hand-off check's rule: from the entry's id and its options as written, the `run` of its Policy.
 */
type HandOffRule = (id: PolicyId, options: Schema.Json) => (input: HookInput) => Effect.Effect<Decision, Error, ConstructorServices | GitReads | PolicyServices>;

/**
 * Decodes the pull request checks' options when the rule runs; options that do not decode fail the call, which the
 * Policy's fail mode answers, naming the problem. So do the decoders below for their checks.
 */
const decodePullRequestOptions = Schema.decodeUnknownEffect(PullRequestOptionsSchema);

/**
 * Decodes the references check's options.
 */
const decodeReferencesOptions = Schema.decodeUnknownEffect(ReferencesOptionsSchema);

/**
 * Decodes the status-follows-PR check's options.
 */
const decodeStatusSyncOptions = Schema.decodeUnknownEffect(StatusSyncOptionsSchema);

/**
 * Decodes the tracker-fields check's options.
 */
const decodeTrackerFieldsOptions = Schema.decodeUnknownEffect(TrackerFieldsOptionsSchema);

/**
 * The `run` of the pull request checks (P13).
 */
const pullRequest = (id: PolicyId, options: Schema.Json) => {
  return (input: HookInput) => {
    return Effect.flatMap(decodePullRequestOptions(options), (decoded) => {
      return pullRequestRun(id, decoded)(input);
    });
  };
};

/**
 * The `run` of the references check (P14).
 */
const references = (id: PolicyId, options: Schema.Json) => {
  return (input: HookInput) => {
    return Effect.flatMap(decodeReferencesOptions(options), (decoded) => {
      return stopCheck({
        id,
        judge: judgeReferences(decoded),
      })(input);
    });
  };
};

/**
 * The `run` of the status-follows-PR check (P15).
 */
const statusSync = (id: PolicyId, options: Schema.Json) => {
  return (input: HookInput) => {
    return Effect.flatMap(decodeStatusSyncOptions(options), (decoded) => {
      return statusSyncRun(id, decoded)(input);
    });
  };
};

/**
 * The `run` of the tracker-fields check (P16).
 */
const trackerFields = (_id: PolicyId, options: Schema.Json) => {
  return (input: HookInput) => {
    return Effect.flatMap(decodeTrackerFieldsOptions(options), (decoded) => {
      return trackerFieldsRun(decoded)(input);
    });
  };
};

/**
 * The rules of the hand-off checks (P13–P16) by constructor name, which `guard-rules.ts` carries into the chunk
 * `hand-off-constructors.ts` loads on demand, so a hook call of a configuration without them never loads their code or
 * their options' schemas.
 */
export const HAND_OFF_RULES: { readonly [Key in HandOffName]: HandOffRule } = {
  'pull-request': pullRequest,
  references,
  'status-sync': statusSync,
  'tracker-fields': trackerFields,
};
