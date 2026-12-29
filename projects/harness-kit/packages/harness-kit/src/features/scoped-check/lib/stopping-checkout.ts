import { Effect, Option } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { counterpartFolder } from '#src/features/project/lib/call-checkout.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';

/**
 * A stop check's `run` that judges a subagent in the working copy it ends in: the folder the Policy works in names the
 * checkout the session started in, while a subagent may have worked in a linked worktree of its own. One that ends
 * outside the Policy's repository is let go, since what the Policy's folder shows is not its work. The main agent is
 * judged in the Policy's folder.
 */
export const inStoppingCheckout = (run: RuleRun): RuleRun => {
  return Effect.fnUntraced(function* (input) {
    if (!HookInputSchema.guards.SubagentStop(input)) {
      return yield* run(input);
    }

    const { root } = yield* PolicyRoot;
    const folder = yield* counterpartFolder(root, input.cwd);

    if (Option.isNone(folder)) {
      return DecisionSchema.cases.Allow.make({});
    }

    return yield* run(input).pipe(
      Effect.provideService(
        PolicyRoot,
        PolicyRoot.of({
          root: folder.value,
        }),
      ),
    );
  });
};
