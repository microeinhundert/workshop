import { Effect, Option, Predicate } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { type ConfiguredPolicy, PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';

/**
 * A Policy's consent, which a scoped Policy gives where its scope is not found.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The folder a configured Policy works in for a call: its scope's root, none where the scope is not found, else the
 * repository root.
 */
const rootFor = (resolver: ProjectResolverApi, scope: Option.Option<PolicyScope>, input: HookInput) => {
  const cwd = Option.some(input.cwd);

  return Option.match(scope, {
    onNone: () => {
      return Effect.asSome(resolver.repositoryRoot(cwd));
    },
    onSome: (found) => {
      return resolver.scopeRoot(cwd, found);
    },
  });
};

/**
 * Runs part of a configured Policy for a call where it works: with that folder as its `PolicyRoot` and the resolver as
 * its `ProjectResolver`, or, where its scope is not found, not at all, answering the given value.
 */
const placement = (resolver: ProjectResolverApi, scope: Option.Option<PolicyScope>) => {
  return <Success, Failure, Requirements>(input: HookInput, absent: Success, effect: Effect.Effect<Success, Failure, PolicyServices | Requirements>) => {
    return Effect.flatMap(rootFor(resolver, scope, input), (root) => {
      return Option.match(root, {
        onNone: () => {
          return Effect.succeed(absent);
        },
        onSome: (found) => {
          return effect.pipe(
            Effect.provideService(
              PolicyRoot,
              PolicyRoot.of({
                root: found,
              }),
            ),
            Effect.provideService(ProjectResolver, resolver),
          );
        },
      });
    });
  };
};

/**
 * Places a configured Policy with the given resolver: each call first finds the folder it works in, then runs it there
 * with that folder as its `PolicyRoot` and the resolver as its `ProjectResolver`; its `afterVerdict` likewise. A scoped
 * Policy whose scope no folder holds allows without running, as the reference harness's stack launcher kept a stack's
 * hooks inert outside it. The lookup runs inside the Policy's `run`, under its timeout and fail mode, so a closed Policy
 * stays closed. The Policy keeps the other services it needs.
 */
export const placePolicy = (resolver: ProjectResolverApi) => {
  return <Requirements>(configured: ConfiguredPolicy<Requirements>): Policy<Requirements> => {
    const { afterVerdict, run, scope, ...rest } = configured;
    const atRoot = placement(resolver, scope);

    const placed: Policy<Requirements> = {
      ...rest,
      run: (input) => {
        return atRoot(input, ALLOW, run(input));
      },
    };

    if (Predicate.isUndefined(afterVerdict)) {
      return placed;
    }

    return {
      ...placed,
      afterVerdict: (input, verdict) => {
        return atRoot(input, undefined, afterVerdict(input, verdict));
      },
    };
  };
};
