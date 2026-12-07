import { causeProblem } from '@microeinhundert/kit-foundation';
import { type Duration, Effect, FileSystem, Function, Option, Path } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { checkedMark, linkedGitDir } from '#src/features/session/api/worktree-marks.ts';
import { type SessionStartCheck, sessionStartRule } from '#src/features/session/lib/session-start-check.ts';

/**
 * Creates the given Policy's mark on the linked worktree the given folder lies in, exclusively, so of two calls at once only one
 * makes it: true when this call made the mark; false when it was there already, and for a checkout that is no linked
 * worktree, the call's folder lying in none. Any other failure, or a defect, is the caller's to recover from.
 */
const createMark = Effect.fnUntraced(function* (cwd: string, id: PolicyId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const checkout = yield* findCheckout(cwd);
  const gitDir = yield* linkedGitDir(checkout);

  if (Option.isNone(gitDir)) {
    return false;
  }

  const mark = checkedMark(path, gitDir.value, id);

  yield* fileSystem.makeDirectory(mark.folder, {
    recursive: true,
  });

  return yield* fileSystem
    .writeFileString(mark.file, '', {
      flag: 'wx',
    })
    .pipe(
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
    );
});

/**
 * Marks the given Policy's check as run on the linked worktree the given folder lies in ({@link createMark}). It never fails: a
 * mark that cannot be made, for any reason but its being there (the commondir probe, the folder or the write failing
 * or dying), is logged (`worktree_check_mark_failed`, with the problem) and reads as false, so a tool call goes ahead
 * unchecked rather than reach the Policy's fail mode, and a session start checks all the same.
 */
const markChecked = (cwd: string, id: PolicyId) => {
  /**
   * Logs that the mark could not be made, with the error or defect that stopped it, and reads as no mark made.
   */
  const unmarked = (problem: string) => {
    return Effect.logWarning('worktree_check_mark_failed').pipe(
      Effect.annotateLogs({
        policy: id,
        problem,
      }),
      Effect.as(false),
    );
  };

  return createMark(cwd, id).pipe(
    Effect.tapError((error) => {
      const problem = causeProblem(error);

      return unmarked(problem);
    }),
    Effect.orElseSucceed(Function.constFalse),
    Effect.catchDefect((defect) => {
      return unmarked(causeProblem(defect));
    }),
  );
};

/**
 * The `run` of a session-start check that also reaches an agent working in a linked git worktree, which gets no
 * `SessionStart` of its own: at a session start it runs as {@link sessionStartRule} does, and on a tool call it runs
 * only for the first call from a linked worktree, adding what it finds to that call's context. A mark per Policy in the
 * worktree's git dir (`harness-kit/session-start-checked/<id>`, written by both) keeps it to once per worktree; a call
 * from a main checkout, which its session start checked, or from outside a repository is allowed at once. The
 * Policy's gate, `worktreeCheckPending`, turns most such calls away before this rule loads; the exclusive create here
 * settles two calls that both passed it.
 */
export const worktreeFirstCallRule = <Requirements>(check: SessionStartCheck<Requirements>, deadline: Duration.Duration, id: PolicyId) => {
  const atStart = sessionStartRule(check, deadline);

  return Effect.fn('worktreeFirstCallRule')(function* (input: HookInput) {
    yield* Effect.annotateCurrentSpan('policy', id);

    const first = yield* markChecked(input.cwd, id);

    if (first || HookInputSchema.isAnyOf(['SessionStart'])(input)) {
      return yield* atStart(input);
    }

    return DecisionSchema.cases.Allow.make({});
  });
};
