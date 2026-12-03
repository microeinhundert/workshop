import { Decision } from '#src/shared/ui/decision-badge.tsx';
import { HookFlow } from '#src/shared/ui/hook-flow.tsx';

/**
 * The components beyond the shell's (fumadocs' defaults, steps, tabs and accordions) a page of `content/docs/` may use
 * without importing them: the decision badge and the diagram of a hook call.
 */
export const MDX_COMPONENTS = {
  Decision,
  HookFlow,
};
