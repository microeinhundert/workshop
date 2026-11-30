import { Duration, Effect } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { callExternal, SHUTDOWN_GRACE } from '#src/shared/api/external-call.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * How much longer than its call's timeout and the call's kill grace an external Policy may run, so that the call's own
 * `ExternalTimedOut` always answers a slow executable, never the dispatcher's timeout.
 */
const DISPATCH_MARGIN = Duration.seconds(1);

/**
 * A Policy run by an executable in any language: the matchers and fail mode of a Policy, and the executable that decides,
 * whose timeout bounds each call.
 */
export interface ExternalPolicyDefinition extends Omit<Policy, 'run' | 'timeout'> {
  readonly external: ExternalExecutable;
}

/**
 * A Policy whose Decisions an external executable makes: each call runs it as `<executable> decide` with the hook call
 * on its standard input and reads the Decision it prints, the same Decision an in-process Policy returns. Any failure
 * of the call (a refusal, a setup failure, a broken protocol, the timeout) is answered by the Policy's fail mode, as an
 * in-process Policy's failure is. The Policy's own timeout is the call's with room for the call to stop the executable,
 * so a slow executable always fails the call with `ExternalTimedOut` first. It needs the process spawner, provided where the Policies are listed.
 */
export const externalPolicy = (definition: ExternalPolicyDefinition): Policy<ChildProcessSpawner.ChildProcessSpawner> => {
  const { external, ...matchers } = definition;

  return {
    ...matchers,
    run: (input) => {
      return Effect.map(callExternal(external, DECIDE_OPERATION, input), (output) => {
        return output.decision;
      });
    },
    timeout: Duration.sum(external.timeout, Duration.sum(SHUTDOWN_GRACE, DISPATCH_MARGIN)),
  };
};
