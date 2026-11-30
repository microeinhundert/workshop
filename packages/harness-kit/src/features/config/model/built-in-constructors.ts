import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [KEEP_AWAKE_CONSTRUCTOR, STOP_COMMAND_CONSTRUCTOR, WORK_SAVED_CONSTRUCTOR];
