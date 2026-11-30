import { Array, Effect, Function, Option, type Path, Predicate } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { combinedDecision, scopeRootsFor } from '#src/features/project/lib/file-placement.ts';
import { type ConfiguredPolicy, PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';

/**
 * The folders a configured Policy works in for a call: a scoped Policy's by the files the call touches and the session
 * folder ({@link scopeRootsFor}), an unscoped Policy's the repository root.
 */
const rootsFor = (resolver: ProjectResolverApi, scope: Option.Option<PolicyScope>, input: HookInput): Effect.Effect<readonly string[], never, Path.Path> => {
  return Option.match(scope, {
    onNone: () => {
      return Effect.map(resolver.repositoryRoot(Option.some(input.cwd)), Array.of);
    },
    onSome: (found) => {
      return scopeRootsFor(resolver, found, input);
    },
  });
};

/**
 * Runs part of a configured Policy for a call once in each folder it works in, one after the other, with that folder
 * as its `PolicyRoot` and the resolver as its `ProjectResolver`, and combines its answers into one (from none where its
 * scope is not found).
 */
const placement = (resolver: ProjectResolverApi, scope: Option.Option<PolicyScope>) => {
  return <Success, Failure, Requirements>(input: HookInput, combine: (answers: readonly Success[]) => Success, effect: Effect.Effect<Success, Failure, PolicyServices | Requirements>) => {
    return Effect.flatMap(rootsFor(resolver, scope, input), (roots) => {
      const answers = Effect.forEach(
        roots,
        (root) => {
          return effect.pipe(
            Effect.provideService(
              PolicyRoot,
              PolicyRoot.of({
                root,
              }),
            ),
            Effect.provideService(ProjectResolver, resolver),
          );
        },
        {
          concurrency: 1,
        },
      );

      return Effect.map(answers, combine);
    });
  };
};

/**
 * Places a configured Policy with the given resolver: each call first finds the folders it works in, then runs it in
 * each with that folder as its `PolicyRoot` and the resolver as its `ProjectResolver`; its `afterVerdict` likewise. A
 * scoped Policy works, for a tool call, at the nearest folder of its scope above each file the call touches (an editing
 * tool's file, a Bash command's writes), else, and for any other call, above the session folder; a call that touches
 * files in two folders of its scope runs it once in each, its Decisions combined as `mergeDecisions` weighs them, so a
 * deny in either folder refuses the call. A scoped Policy whose scope no folder holds allows without running, as the
 * reference harness's stack launcher kept a stack's hooks inert outside it. The lookup runs inside the Policy's `run`,
 * under its timeout and fail mode, so a closed Policy stays closed. The Policy keeps the other services it needs, and
 * reads the call's paths (`Path`).
 */
export const placePolicy = (resolver: ProjectResolverApi) => {
  return <Requirements>(configured: ConfiguredPolicy<Requirements>): Policy<Path.Path | Requirements> => {
    const { afterVerdict, run, scope, ...rest } = configured;
    const atRoots = placement(resolver, scope);

    const placed: Policy<Path.Path | Requirements> = {
      ...rest,
      run: (input) => {
        return atRoots(input, combinedDecision, run(input));
      },
    };

    if (Predicate.isUndefined(afterVerdict)) {
      return placed;
    }

    return {
      ...placed,
      afterVerdict: (input, verdict) => {
        return atRoots(input, Function.constVoid, afterVerdict(input, verdict));
      },
    };
  };
};
