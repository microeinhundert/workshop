import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-session-start.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { HOOK_BYPASS } from '#src/features/protection/lib/hook-bypass-policy.ts';
import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-policy.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [KEEP_AWAKE_CONSTRUCTOR, SELF_PROTECTION, HOOK_BYPASS, CODEGRAPH_CONSTRUCTOR, WORKSPACE_LINKS_CONSTRUCTOR, WORKTREE_HEALTH_CONSTRUCTOR, STOP_COMMAND_CONSTRUCTOR, WORK_SAVED_CONSTRUCTOR];
