import { Decision } from '#src/shared/ui/decision-badge.tsx';
import { HookFlow } from '#src/shared/ui/hook-flow.tsx';
import { PolicyGlance } from '#src/shared/ui/policy-glance.tsx';

/**
 * The components beyond the shell's (fumadocs' defaults, steps, tabs and accordions) a page of `content/docs/` may use
 * without importing them: the decision badge, the diagram of a hook call and the "At a glance" card of a page of
 * Built-in Policies, which the build generates.
 */
export const MDX_COMPONENTS = {
  Decision,
  HookFlow,
  PolicyGlance,
};
