import { Array, Config, Duration, Effect, FileSystem, Function, Option, Path, Predicate, Record, Result, Schema, Tuple } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { hookBypass, type HookDisableEnv } from '#src/features/protection/model/hook-bypass.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * A route that is refused unless the configuration switches it off.
 */
const REFUSED = Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));

/**
 * A hook-disable variable as a configuration writes it: `{ name, value, onlyIfExists? }`.
 */
const HookDisableEnvSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  onlyIfExists: Schema.optionalKey(Schema.NonEmptyString),
  value: Schema.String,
});

/**
 * The hook-disable variable refused when a configuration names none: husky's `HUSKY=0`, where `.husky` exists.
 */
const HUSKY: HookDisableEnv = {
  name: 'HUSKY',
  onlyIfExists: '.husky',
  value: '0',
};

/**
 * The options of `hook-bypass`: `noVerify` (`--no-verify`, `-n` on a commit), `hooksPath` (`core.hooksPath` set on the
 * command line or with `git config` in a line that commits), both on unless set to `false`, and `disableEnvs`, the
 * variables that turn a hook manager off (`HUSKY=0` where `.husky` exists, unless given).
 */
const HookBypassOptionsSchema = Schema.Struct({
  disableEnvs: Schema.Array(HookDisableEnvSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed([HUSKY]))),
  hooksPath: REFUSED,
  noVerify: REFUSED,
});

/**
 * The decoded options of `hook-bypass`.
 */
type HookBypassOptions = typeof HookBypassOptionsSchema.Type;

/**
 * A variable of the environment the hook runs in, which Claude Code gives it from the session's start.
 */
const variable = (name: string) => {
  return Config.option(Config.String(name)).pipe(
    Effect.orElseSucceed(() => {
      return Option.none<string>();
    }),
  );
};

/**
 * Whether two hook-disable variables are the same rule.
 */
const sameDisableEnv = Schema.toEquivalence(HookDisableEnvSchema);

/**
 * The hook-disable variables that apply in the working copy of the given folder: those without `onlyIfExists`, and
 * those whose `onlyIfExists` exists at the working copy's root.
 */
const applyingDisableEnvs = Effect.fnUntraced(function* (folder: string, envs: readonly HookDisableEnv[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const checkout = yield* findCheckout(folder);

  const root = Option.match(checkout, {
    onNone: Function.constant(folder),
    onSome: ({ root: checkoutRoot }) => {
      return checkoutRoot;
    },
  });

  return yield* Effect.filter(envs, (env) => {
    return Option.match(Option.fromUndefinedOr(env.onlyIfExists), {
      onNone: () => {
        return Effect.succeed(true);
      },
      onSome: (marker) => {
        return fileSystem.exists(path.join(root, marker)).pipe(Effect.orElseSucceed(Function.constFalse));
      },
    });
  });
});

/**
 * The values the session's environment gives the hook-disable variables.
 */
const sessionEnvironment = Effect.fnUntraced(function* (envs: readonly HookDisableEnv[]) {
  const values = yield* Effect.forEach(
    envs,
    (env) => {
      return Effect.map(
        variable(env.name),
        Option.map((text) => {
          return Tuple.make(env.name, text);
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  return Record.fromEntries(Array.getSomes(values));
});

/**
 * The Decision of `hook-bypass` for a Bash command run from the given folder.
 */
const bypassDecision = Effect.fnUntraced(function* (options: HookBypassOptions, call: { readonly command: string; readonly cwd: string }) {
  const project = yield* Effect.map(variable('CLAUDE_PROJECT_DIR'), Option.getOrElse(Function.constant(call.cwd)));
  const disableEnvs = yield* applyingDisableEnvs(project, options.disableEnvs);
  const environment = yield* sessionEnvironment(disableEnvs);

  const bypass = hookBypass(
    call.command,
    {
      cwd: call.cwd,
      environment: {},
    },
    {
      disableEnvs,
      environment,
      hooksPath: options.hooksPath,
      noVerify: options.noVerify,
    },
  );

  return Option.match(bypass, {
    onNone: () => {
      return DecisionSchema.cases.Allow.make({});
    },
    onSome: ({ fix, route }) => {
      return DecisionSchema.cases.Deny.make({
        fix,
        reason: `Blocked: ${route}, which the repository's git hooks exist to run.`,
      });
    },
  });
});

/**
 * `hook-bypass`, on by default: refuses a Bash command that runs a hook-running git subcommand (`commit`, `push`,
 * `merge`, `rebase`, `am`) around its hooks: `--no-verify` (`-n` for a commit), `-c core.hooksPath=…`, `git config
 * core.hooksPath <path>` in the same line, or a hook-disable variable (`HUSKY=0` where `.husky` exists) before it,
 * exported in the line or in the session's environment. A configuration switches a route off; an extending one may not.
 */
export const HOOK_BYPASS = policyConstructor({
  defaultId: PolicyIdSchema.make('hook-bypass'),
  failMode: 'closed',
  loosenings: (central, local) => {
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
  },
  make: (options) => {
    return {
      events: ['PreToolUse'],
      run: (input) => {
        const call = Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), (toolCall) => {
          return Option.map(Option.filter(toolCall.toolInput.command, Predicate.isString), (command) => {
            return {
              command,
              cwd: toolCall.cwd,
            };
          });
        });

        return Option.match(call, {
          onNone: () => {
            return Effect.succeed(DecisionSchema.cases.Allow.make({}));
          },
          onSome: (bashCall) => {
            return bypassDecision(options, bashCall);
          },
        });
      },
      tools: ['Bash'],
    };
  },
  name: PolicyConstructorNameSchema.make('hook-bypass'),
  options: HookBypassOptionsSchema,
  timeout: Duration.seconds(2),
});
