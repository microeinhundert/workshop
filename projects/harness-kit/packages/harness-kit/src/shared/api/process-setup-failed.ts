import type { ProcessLost, ProcessNotStarted } from '@microeinhundert/effect-kit';
import { Function, Match } from 'effect';

import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';

/**
 * The failure of a call whose process never ran to a result for the platform's reason: `ExternalSetupFailed` for a
 * process that could not be started (`it could not be run: …`) and for one lost after it started (`it was lost after it
 * started: …`), keeping the platform error as its cause.
 */
export const processSetupFailed = (executable: string, operation: string) => {
  return (reason: ProcessLost | ProcessNotStarted) => {
    const problem = Match.value(reason).pipe(Match.tag('ProcessLost', Function.constant('was lost after it started')), Match.tag('ProcessNotStarted', Function.constant('could not be run')), Match.exhaustive);

    return ExternalSetupFailed.make({
      ...callFailureFields(executable, operation, `it ${problem}: ${reason.message}`),
      cause: reason.cause,
    });
  };
};
