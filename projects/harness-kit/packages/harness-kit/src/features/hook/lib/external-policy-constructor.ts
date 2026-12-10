// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function, Option, Schema, Struct } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { DEFAULT_ADAPTER_TIMEOUT } from '#src/features/config/model/config-adapters.ts';
import { externalPolicyTimeout } from '#src/features/hook/lib/external-policy.ts';
import { HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * The options of an external Policy, as a configuration writes them. Each option's meaning and default are on the
 * option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the
 * docs site's option tables render.
 */
export const ExternalPolicyOptionsSchema = Schema.Struct({
  adapter: Schema.NonEmptyString.annotate({
    description: "The adapter that decides, by its name under the configuration's `adapters`.",
    examples: ['secrets-guard'],
  }),
  agentTypes: Schema.String.annotate({
    examples: ['verifier'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'The agent types the Policy runs for; every agent and the main session when absent.',
    })
    .pipe(Schema.optionalKey),
  events: Schema.NonEmptyArray(HookEventSchema).annotate({
    description: 'The hook events the Policy runs for.',
  }),
  timeoutMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: "How long one `decide` may take, in milliseconds; the adapter's own timeout when shorter, 10000 when absent. The Policy's timeout follows from it.",
    }),
  ),
  tools: Schema.String.annotate({
    examples: ['Bash'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'The tools the Policy runs for, each a name or a name with `*` for any run of characters; every tool when absent.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * The options of an external Policy, decoded.
 */
export type ExternalPolicyOptions = typeof ExternalPolicyOptionsSchema.Type;

/**
 * How long one `decide` of an external Policy may take: its `timeoutMillis`, else an adapter's default call timeout.
 */
export const decideTimeout = (options: ExternalPolicyOptions): Duration.Duration => {
  return Option.match(Option.fromUndefinedOr(options.timeoutMillis), {
    onNone: Function.constant(DEFAULT_ADAPTER_TIMEOUT),
    onSome: Duration.millis,
  });
};

/**
 * The constructor `external`: `{ "use": "external", "id": "secrets", "options": { "adapter": "secrets-guard", "events":
 * ["PreToolUse"], "tools": ["Bash"] } }` runs the executable of the configuration's adapter `secrets-guard` (`adapters:
 * { "secrets-guard": { "executable": "./bin/secrets-guard", "timeoutMillis": 5000 }
 * }`) as `externalPolicy` does (its rule is `external-rule.ts`): it decides each call (`decide`), and any failure of
 * the call is answered by the Policy's fail mode, `closed` unless the entry opens it. One `decide` takes at most the
 * option `timeoutMillis` (10 seconds when absent), or the adapter's own timeout when that is shorter, and the Policy's
 * timeout follows from it with room for the call to stop the executable (`timeoutOf`), so a slow executable always
 * fails the call with `ExternalTimedOut` first. An extending entry must keep its options.
 */
export const EXTERNAL_POLICY_CONSTRUCTOR = builtInConstructor({
  decide: ({ externalRule }, options) => {
    return externalRule(options);
  },
  failMode: 'closed',
  matchers: (options) => {
    return Struct.omit(options, ['adapter', 'timeoutMillis']);
  },
  name: 'external',
  options: ExternalPolicyOptionsSchema,
  rules: () => {
    return import('#src/features/hook/lib/external-rule.ts');
  },
  timeout: externalPolicyTimeout(DEFAULT_ADAPTER_TIMEOUT),
  timeoutOf: (options) => {
    return externalPolicyTimeout(decideTimeout(options));
  },
});
