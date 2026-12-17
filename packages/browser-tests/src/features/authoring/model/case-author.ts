import type { Effect } from 'effect';

import type { ClaudeUnavailable } from '#src/features/claude/model/claude-failures.ts';
import type { SpecOutcome } from '#src/features/run/model/spec-outcome.ts';
import type { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * A judgement on a failed spec run: the app is at fault, or the spec is, in which case a repaired spec replaces it.
 * Either way the explanation says why.
 */
export type Judgement =
  | {
      readonly explanation: string;
      readonly fault: 'app';
    }
  | {
      readonly explanation: string;
      readonly fault: 'spec';
      readonly repairedSpec: string;
    };

/**
 * Whoever writes the spec of one case and stands behind it: it provides the first spec and judges every failed run
 * of a spec, repairing a spec that was at fault. Specs are named by their absolute paths.
 */
export interface CaseAuthor {
  readonly firstSpec: Effect.Effect<string, ClaudeUnavailable | ToolFailed>;
  readonly judge: (spec: string, outcome: SpecOutcome, failure: string) => Effect.Effect<Judgement, ClaudeUnavailable | ToolFailed>;
}
