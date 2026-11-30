import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { EXTERNAL_POLICY_CONSTRUCTOR } from '#src/features/hook/lib/external-policy-constructor.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { HOOK_BYPASS } from '#src/features/protection/lib/hook-bypass-policy.ts';
import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-policy.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [EXTERNAL_POLICY_CONSTRUCTOR, KEEP_AWAKE_CONSTRUCTOR, SELF_PROTECTION, HOOK_BYPASS];
