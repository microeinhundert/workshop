import { Option } from 'effect';

import { exploreDecision } from '#src/features/codegraph/lib/codegraph-explore.ts';
import { codeGraphContexts } from '#src/features/codegraph/lib/codegraph-index.ts';
import { codeGraphStopSync } from '#src/features/codegraph/lib/codegraph-stop.ts';
import { unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';
import { type CodeGraphOptions, codeGraphSettings } from '#src/features/codegraph/model/codegraph-options.ts';
import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';

/**
 * The codegraph Policy's rule for the given options. At a session start, it syncs the CodeGraph index of the checkout
 * the session works in and adds the context that tells the agent to ask CodeGraph first; a sync that cannot be run,
 * that a signal ends, that crashes or that outlasts its deadline says why and how to sync by hand. On a call of
 * `codegraph_explore`, it keeps an agent in another checkout than the session's, such as a git worktree, to that
 * checkout's own index (`exploreDecision`).
 */
export const codeGraphRule = (options: CodeGraphOptions, entry: ConstructedEntry): RuleRun => {
  const settings = codeGraphSettings(options);

  const atSessionStart = sessionStartRule(
    {
      check: (root) => {
        return codeGraphContexts(root, settings);
      },
      unchecked: (root, reason) => {
        return unsyncedContext(root, reason, {
          ask: settings.context,
          exec: Option.none(),
        });
      },
    },
    settings.deadline,
  );

  const atStop = codeGraphStopSync(settings, entry);

  return (input) => {
    if (HookInputSchema.isAnyOf(['PreToolUse'])(input)) {
      return exploreDecision(input, settings);
    }

    if (HookInputSchema.isAnyOf(['Stop'])(input)) {
      return atStop(input);
    }

    return atSessionStart(input);
  };
};
