import { Array, Duration, Effect, Function, Option, Predicate, Schema, Struct } from 'effect';

import { ConfigAdapters, DEFAULT_ADAPTER_TIMEOUT, type ExternalAdapter } from '#src/features/config/model/config-adapters.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { externalDecision, externalPolicyTimeout } from '#src/features/hook/lib/external-policy.ts';
import { HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * The options of an external Policy: the adapter that decides, by its name under the configuration's `adapters`, the
 * events it runs for and its matchers (`tools`, `agentTypes`), as a Policy's, and `timeoutMillis`, how long one
 * `decide` may take (the adapter's own timeout when shorter; 10 seconds when absent), from which the Policy's timeout
 * follows.
 */
export const ExternalPolicyOptionsSchema = Schema.Struct({
  adapter: Schema.NonEmptyString,
  agentTypes: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  events: Schema.NonEmptyArray(HookEventSchema),
  timeoutMillis: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  tools: Schema.String.pipe(Schema.Array, Schema.optionalKey),
});

/**
 * The options of an external Policy, decoded.
 */
export type ExternalPolicyOptions = typeof ExternalPolicyOptionsSchema.Type;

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
 * How long one `decide` of an external Policy may take: its `timeoutMillis`, else an adapter's default call timeout.
 */
const decideTimeout = (options: ExternalPolicyOptions): Duration.Duration => {
  return Option.match(Option.fromUndefinedOr(options.timeoutMillis), {
    onNone: Function.constant(DEFAULT_ADAPTER_TIMEOUT),
    onSome: Duration.millis,
  });
};

/**
 * The rule of an external Policy: each call runs `<executable> decide` of the configured adapter with the hook call
 * and reads its Decision.
 */
const externalRule = (options: ExternalPolicyOptions): PolicyRule => {
  const callTimeout = decideTimeout(options);

  return {
    ...Struct.omit(options, ['adapter', 'timeoutMillis']),
    run: (input) => {
      return Effect.flatMap(deciderNamed(options.adapter), (decider) => {
        const bounded: ExternalExecutable = {
          executable: decider.executable,
          timeout: Duration.min(decider.timeout, callTimeout),
        };

        return externalDecision(bounded, input);
      });
    },
  };
};

/**
 * The constructor `external`: `{ "use": "external", "id": "secrets", "options": { "adapter": "secrets-guard", "events":
 * ["PreToolUse"], "tools": ["Bash"] } }` runs the executable of the configuration's adapter `secrets-guard` (`adapters:
 * { "secrets-guard": { "executable": "./bin/secrets-guard", "timeoutMillis": 5000 } }`) as `externalPolicy` does: it
 * decides each call (`decide`), and any failure of the call is answered by the Policy's fail mode, `closed` unless the
 * entry opens it. One `decide` takes at most the option `timeoutMillis` (10 seconds when absent), or the adapter's
 * own timeout when that is shorter, and the Policy's timeout follows from it with room for the call to stop the
 * executable (`timeoutOf`), so a slow executable always fails the call with `ExternalTimedOut` first. An extending
 * entry must keep its options.
 */
export const EXTERNAL_POLICY_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: externalRule,
  name: PolicyConstructorNameSchema.make('external'),
  options: ExternalPolicyOptionsSchema,
  timeout: externalPolicyTimeout(DEFAULT_ADAPTER_TIMEOUT),
  timeoutOf: (options) => {
    return externalPolicyTimeout(decideTimeout(options));
  },
});
