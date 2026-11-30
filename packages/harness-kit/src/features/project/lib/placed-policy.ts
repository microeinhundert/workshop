import { Effect, Option } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { type ConfiguredPolicy, PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';

/**
 * A Policy's consent, which a scoped Policy gives where its scope is not found.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The folder a configured Policy works in for a call: its scope's root, none where the scope is not found, else the
 * repository root.
 */
const rootFor = (resolver: ProjectResolverApi, policy: ConfiguredPolicy, input: HookInput) => {
  const cwd = Option.some(input.cwd);

  return Option.match(policy.scope, {
    onNone: () => {
      return Effect.asSome(resolver.repositoryRoot(cwd));
    },
    onSome: (scope) => {
      return resolver.scopeRoot(cwd, scope);
    },
  });
};

/**
 * Places a configured Policy with the given resolver: each call first finds the folder it works in, then runs it there
 * with that folder as its `PolicyRoot` and the resolver as its `ProjectResolver`. A scoped Policy whose scope no folder
 * holds allows without running, as the reference harness's stack launcher kept a stack's hooks inert outside it. The
 * lookup runs inside the Policy's `run`, under its timeout and fail mode, so a closed Policy stays closed.
 */
export const placePolicy = (resolver: ProjectResolverApi) => {
  return (configured: ConfiguredPolicy): Policy => {
    const { scope: _scope, ...policy } = configured;

    return {
      ...policy,
      run: Effect.fn('placedPolicy.run')(function* (input: HookInput) {
        const root = yield* rootFor(resolver, configured, input);

        if (Option.isNone(root)) {
          return ALLOW;
        }

        return yield* configured.run(input).pipe(
          Effect.provideService(
            PolicyRoot,
            PolicyRoot.of({
              root: root.value,
            }),
          ),
          Effect.provideService(ProjectResolver, resolver),
        );
      }),
    };
  };
};
