import { Effect } from 'effect';

import type { RuleAfterVerdict } from '#src/features/config/lib/built-in-constructor.ts';
import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { keepAwakeAfterVerdict } from '#src/features/power/lib/keep-awake.ts';
import type { KeepAwakeOptions } from '#src/features/power/model/keep-awake-options.ts';

/**
 * The keep-awake Policy's work after a Verdict for the given options (`keep-awake-constructor.ts`): the machine's
 * processes are built on the process spawner the configuration's Policies are given, beside the session state.
 */
export const keepAwakeRule = (options: KeepAwakeOptions): RuleAfterVerdict => {
  const afterVerdict = keepAwakeAfterVerdict(options);

  return (input, verdict) => {
    return afterVerdict(input, verdict).pipe(Effect.provideServiceEffect(KeepAwakeProcesses, KeepAwakeProcesses.make));
  };
};
