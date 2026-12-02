import { Array, Effect, FileSystem, Function, Option, Path, Predicate, Record, Tuple } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { HookBypassOptions, HookDisableEnv } from '#src/features/protection/model/hook-bypass-options.ts';
import { hookBypass } from '#src/features/protection/model/hook-bypass.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The hook-disable variables that apply in the working copy of the given folder: those without `onlyIfExists`, and
 * those whose `onlyIfExists` exists at the working copy's root. A marker the file system cannot look at fails the
 * Policy, which then denies by its fail mode, rather than dropping the rule.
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
        return fileSystem.exists(path.join(root, marker));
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
        sessionVariable(env.name),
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
  const project = yield* Effect.map(sessionVariable('CLAUDE_PROJECT_DIR'), Option.getOrElse(Function.constant(call.cwd)));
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
 * The rule of `hook-bypass` (`hook-bypass-constructor.ts`): a Bash call is judged by its command; every other call is
 * allowed.
 */
export const hookBypassRule = (options: HookBypassOptions): RuleRun => {
  return (input) => {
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
  };
};
