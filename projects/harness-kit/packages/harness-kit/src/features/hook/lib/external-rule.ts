import { Array, Duration, Effect, Predicate } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { ConfigAdapters, type ExternalAdapter } from '#src/features/config/model/config-adapters.ts';
import { decideTimeout, type ExternalPolicyOptions } from '#src/features/hook/lib/external-policy-constructor.ts';
import { externalDecision } from '#src/features/hook/lib/external-policy.ts';
import { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * The executable adapter of the given name, or the setup failure that names what to configure.
 */
const deciderNamed = Effect.fn('deciderNamed')(function* (name: string) {
  const { adapters } = yield* ConfigAdapters;

  const decider = Array.findFirst(adapters, (adapter): adapter is ExternalAdapter => {
    return adapter.name === name && Predicate.isTagged(adapter, 'External');
  });

  return yield* Effect.fromOption(decider).pipe(
    Effect.mapError(() => {
      return ExternalSetupFailed.make(callFailureFields(name, DECIDE_OPERATION.name, `setup failed: no executable adapter named ${name} is configured; name one as \`adapters.${name}: { executable, timeoutMillis }\` in the harness configuration`));
    }),
  );
});

/**
 * The rule of an external Policy (`external-policy-constructor.ts`): each call runs `<executable> decide` of the
 * configured adapter with the hook call and reads its Decision.
 */
export const externalRule = (options: ExternalPolicyOptions): RuleRun => {
  const callTimeout = decideTimeout(options);

  return (input) => {
    return Effect.flatMap(deciderNamed(options.adapter), (decider) => {
      const bounded: ExternalExecutable = {
        executable: decider.executable,
        timeout: Duration.min(decider.timeout, callTimeout),
      };

      return externalDecision(bounded, input);
    });
  };
};
