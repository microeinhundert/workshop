import { Array, Duration, Function, Result } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { type HookBypassOptions, HookBypassOptionsSchema, sameDisableEnv } from '#src/features/protection/model/hook-bypass-options.ts';

/**
 * The ways local options loosen the extended configuration's: each route it no longer refuses.
 */
const bypassLoosenings = (central: HookBypassOptions, local: HookBypassOptions) => {
  const switches = [
    {
      loosened: central.noVerify && !local.noVerify,
      loosening: 'no longer refuses --no-verify (noVerify)',
    },
    {
      loosened: central.hooksPath && !local.hooksPath,
      loosening: 'no longer refuses a hooks path (hooksPath)',
    },
    ...Array.map(central.disableEnvs, (env) => {
      return {
        loosened: !Array.some(local.disableEnvs, (localEnv) => {
          return sameDisableEnv(env, localEnv);
        }),
        loosening: `no longer refuses ${env.name}=${env.value} (disableEnvs)`,
      };
    }),
  ];

  return Array.filterMap(switches, ({ loosened, loosening }) => {
    if (!loosened) {
      return Result.failVoid;
    }

    return Result.succeed(loosening);
  });
};

/**
 * `hook-bypass`, on by default: refuses a Bash command that runs a hook-running git subcommand (`commit`, `push`,
 * `merge`, `rebase`, `am`) around its hooks: `--no-verify` (`-n` for a commit), `-c core.hooksPath=…`, `git config
 * core.hooksPath <path>` in the same line, or a hook-disable variable (`HUSKY=0` where `.husky` exists) before it,
 * exported in the line or in the session's environment. A configuration switches a route off; an extending one may not.
 * Its rule is `hook-bypass-rule.ts`.
 */
export const HOOK_BYPASS = builtInConstructor({
  decide: ({ hookBypassRule }, options) => {
    return hookBypassRule(options);
  },
  defaultId: PolicyIdSchema.make('hook-bypass'),
  failMode: 'closed',
  loosenings: bypassLoosenings,
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash'],
  }),
  name: PolicyConstructorNameSchema.make('hook-bypass'),
  options: HookBypassOptionsSchema,
  rules: () => {
    return import('#src/features/protection/lib/hook-bypass-rule.ts');
  },
  timeout: Duration.seconds(2),
});
