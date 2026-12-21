import { Effect, Function } from 'effect';

import type { RuleGate } from '#src/features/config/lib/built-in-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { unmarkedWorktree } from '#src/features/session/api/worktree-marks.ts';

/**
 * Whether the given Policy's worktree check has anything to do for a call: always at a session start, and on a tool
 * call only from a linked worktree that has no mark of the Policy yet. It reads a few files and loads nothing, so the
 * rule's module loads for neither a call from a main checkout nor one from a worktree already checked. A read that
 * fails admits the call, whose rule recovers from it and logs it (`worktreeFirstCallRule`); one that dies reaches the
 * dispatcher, which logs it as `policy_failed_open`.
 */
export const worktreeCheckPending = (id: PolicyId): RuleGate => {
  return (input: HookInput) => {
    if (HookInputSchema.isAnyOf(['SessionStart'])(input)) {
      return Effect.succeed(true);
    }

    return unmarkedWorktree(input.cwd, id).pipe(Effect.orElseSucceed(Function.constTrue));
  };
};
