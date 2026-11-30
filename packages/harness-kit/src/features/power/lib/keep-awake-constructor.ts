import { Array, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { KEEP_AWAKE_EVENTS, KEEP_AWAKE_TIMEOUT, KeepAwakeOptionsSchema } from '#src/features/power/model/keep-awake.ts';

/**
 * The constructor `keep-awake` (P20): `{ "use": "keep-awake", "id": "keep-awake", "options": { "command": ["caffeinate",
 * "-i", "-t", "3600"], "rearmOnStopBlock": true } }` holds the machine awake from a prompt to the stop that ends the
 * turn (`keepAwakePolicy`), on the machine's own processes. It allows every call and does its work after the Verdict
 * (`keep-awake-rule.ts`). It fails open, and no change of its options loosens a guardrail, since it guards nothing.
 */
export const KEEP_AWAKE_CONSTRUCTOR = builtInConstructor({
  afterVerdict: ({ keepAwakeRule }, options) => {
    return keepAwakeRule(options);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant({
    events: KEEP_AWAKE_EVENTS,
  }),
  name: PolicyConstructorNameSchema.make('keep-awake'),
  options: KeepAwakeOptionsSchema,
  rules: () => {
    return import('#src/features/power/lib/keep-awake-rule.ts');
  },
  timeout: KEEP_AWAKE_TIMEOUT,
});
