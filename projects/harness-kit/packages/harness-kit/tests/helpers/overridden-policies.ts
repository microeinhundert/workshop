import { Array, ConfigProvider, Context, Duration, Effect, FileSystem, Function, Option, Path, pipe } from 'effect';

import { withOverride } from '#src/features/config/lib/policy-override.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema, type PolicyOverride, providePolicy } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import type { SessionVariables } from '#tests/helpers/protected-project.ts';

/**
 * A stand-in Policy that refuses every Bash call, with the given override.
 */
export const refusing = (id: string, override: PolicyOverride): Policy => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: PolicyIdSchema.make(id),
    override,
    run: () => {
      return Effect.succeed(
        DecisionSchema.cases.Deny.make({
          fix: 'Do something else.',
          reason: `${id} refuses it.`,
        }),
      );
    },
    timeout: Duration.seconds(1),
  };
};

/**
 * The environment a stand-in session started with: its project folder and home folder, and the given variables.
 */
export const environment = (home: string, variables: SessionVariables = {}) => {
  return ConfigProvider.fromUnknown({
    CLAUDE_PROJECT_DIR: '/work/repository',
    HOME: home,
    ...variables,
  });
};

/**
 * What the given Policies, each with its override applied, answer a Bash call with the given command in the given
 * environment: the denial, else the context.
 */
export const answer = Effect.fn('answer')(function* (policies: readonly Policy[], command: string, provider: ConfigProvider.ConfigProvider) {
  const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

  const context = pipe(services, Context.add(ConfigProvider.ConfigProvider, provider));

  const overridden = Array.map(policies, (policy) => {
    return providePolicy<FileSystem.FileSystem | Path.Path>(withOverride(policy), context);
  });

  const verdict = yield* dispatchHook(overridden, preToolUse(command));

  return Option.getOrElse(verdict.denial, () => {
    return Option.getOrElse(verdict.context, Function.constant('allowed'));
  });
});
