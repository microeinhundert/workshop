import { Effect } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { callExternal } from '#src/shared/api/external-call.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * A Policy run by an executable in any language: the matchers and fail mode of a Policy, and the executable that decides,
 * whose timeout is the Policy's.
 */
export interface ExternalPolicyDefinition extends Omit<Policy, 'run' | 'timeout'> {
  readonly external: ExternalExecutable;
}

/**
 * A Policy whose Decisions an external executable makes: each call runs it as `<executable> decide` with the hook call
 * on its standard input and reads the Decision it prints, the same Decision an in-process Policy returns. Any failure
 * of the call (a refusal, a setup failure, a broken protocol, the timeout) is answered by the Policy's fail mode, as an
 * in-process Policy's failure is. It needs the process spawner, provided where the Policies are listed.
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
    timeout: external.timeout,
  };
};
