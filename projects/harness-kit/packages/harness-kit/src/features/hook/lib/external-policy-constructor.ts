// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Struct } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { DEFAULT_ADAPTER_TIMEOUT } from '#src/features/config/model/config-adapters.ts';
import { externalPolicyTimeout } from '#src/features/hook/lib/external-policy.ts';
import { ExternalPolicyOptionsSchema } from '#src/features/hook/model/external-policy-options.ts';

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
    return externalPolicyTimeout(Duration.millis(options.timeoutMillis));
  },
});
