import { NodeServices } from '@effect/platform-node';
import { Array, Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { allowEveryCall, KEEP_AWAKE_EVENTS, KEEP_AWAKE_TIMEOUT, keepAwakeAfterVerdict } from '#src/features/power/lib/keep-awake.ts';
import { type KeepAwakeOptions, KeepAwakeOptionsSchema } from '#src/features/power/model/keep-awake.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * What the keep-awake Policy runs on: the machine's processes and the session state, on Node.
 */
const KEEP_AWAKE_SERVICES = Layer.merge(KeepAwakeProcesses.layerNoDeps, SessionState.layerNoDeps).pipe(Layer.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)));

/**
 * The keep-awake Policy's rule for the given options, on the machine's processes and the session state.
 */
const keepAwakeRule = (options: KeepAwakeOptions): PolicyRule => {
  const afterVerdict = keepAwakeAfterVerdict(options);

  return {
    afterVerdict: (input, verdict) => {
      return afterVerdict(input, verdict).pipe(Effect.provide(KEEP_AWAKE_SERVICES));
    },
    events: KEEP_AWAKE_EVENTS,
    run: allowEveryCall,
  };
};

/**
 * The constructor `keep-awake` (P20): `{ "use": "keep-awake", "id": "keep-awake", "options": { "command": ["caffeinate",
 * "-i", "-t", "3600"], "rearmOnStopBlock": true } }` holds the machine awake from a prompt to the stop that ends the
 * turn (`keepAwakePolicy`), on the machine's own processes. It fails open, and no change of its options loosens a guardrail, since it guards nothing.
 */
export const KEEP_AWAKE_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  make: keepAwakeRule,
  name: PolicyConstructorNameSchema.make('keep-awake'),
  options: KeepAwakeOptionsSchema,
  timeout: KEEP_AWAKE_TIMEOUT,
});
