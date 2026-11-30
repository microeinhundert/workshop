import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { EXTERNAL_POLICY_CONSTRUCTOR } from '#src/features/hook/lib/external-policy-constructor.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [EXTERNAL_POLICY_CONSTRUCTOR, KEEP_AWAKE_CONSTRUCTOR];
