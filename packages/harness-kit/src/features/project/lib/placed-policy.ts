import { Array, Effect, Function, Option, type Path, Predicate } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { type ConfiguredPolicy, PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';
import type { ToolUse } from '#src/features/protection/lib/tool-call-writes.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * A Policy's consent, which a scoped Policy gives where its scope is not found.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * Whether a call is a tool call, which may touch files.
 */
const isToolUse = HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse']);

/**
 * The placement of a scoped Policy by the files a tool call touches, loaded on the first such call, so a configuration
 * without a scoped Policy never loads it.
 */
const filePlacement = loadChunk(() => {
  return import('#src/features/project/lib/file-placement.ts');
});

/**
 * How a placed part of a Policy answers: the value where its scope is not found, and its answers in several folders
 * combined into one with the given combination of Decisions.
 */
interface PlacedAnswer<Success> {
  readonly absent: Success;
  readonly combine: (combineDecisions: (decisions: readonly Decision[]) => Decision, answers: readonly Success[]) => Success;
}

/**
 * The answer of a `run`: no objection where it does not run, its Decisions combined where it runs in several folders.
 */
const RUN_ANSWER: PlacedAnswer<Decision> = {
  absent: ALLOW,
  combine: (combineDecisions, decisions) => {
    return combineDecisions(decisions);
  },
};

/**
 * The answer of an `afterVerdict`: nothing, wherever it runs.
 */
const AFTER_VERDICT_ANSWER: PlacedAnswer<void> = {
  absent: undefined,
  combine: Function.constVoid,
};

/**
 * The folder a configured Policy works in for a call that touches no file: its scope's root from the session folder,
 * none where the scope is not found, else the repository root.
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
 * Runs part of a configured Policy in a folder, with that folder as its `PolicyRoot` and the resolver as its
 * `ProjectResolver`.
 */
const runIn = <Success, Failure, Requirements>(resolver: ProjectResolverApi, effect: Effect.Effect<Success, Failure, PolicyServices | Requirements>) => {
  return (root: string) => {
    return effect.pipe(
      Effect.provideService(
        PolicyRoot,
        PolicyRoot.of({
          root,
        }),
      ),
      Effect.provideService(ProjectResolver, resolver),
    );
  };
};

/**
 * Runs part of a scoped Policy for a tool call once in each folder of its scope that the call's files lie in
 * (`file-placement.ts`), one after the other, its answers combined; not at all where no folder is found.
 */
const atTouchedFiles = (resolver: ProjectResolverApi, scope: PolicyScope) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(call: ToolUse, answer: PlacedAnswer<Success>, at: (root: string) => Effect.Effect<Success, Failure, Requirements>) {
    const { combinedDecision, scopeRootsFor } = yield* filePlacement;
    const roots = yield* scopeRootsFor(resolver, scope, call);

    const answers = yield* Effect.forEach(roots, at, {
      concurrency: 1,
    });

    if (Array.isReadonlyArrayEmpty(answers)) {
      return answer.absent;
    }

    return answer.combine(combinedDecision, answers);
  });
};

/**
 * Runs part of a configured Policy for a call where it works: a scoped Policy on a tool call by the files the call
 * touches ({@link atTouchedFiles}), any other at its {@link rootFor}, or, where its scope is not found, not at all.
 */
const placement = (resolver: ProjectResolverApi, scope: Option.Option<PolicyScope>) => {
  return <Success, Failure, Requirements>(input: HookInput, answer: PlacedAnswer<Success>, effect: Effect.Effect<Success, Failure, PolicyServices | Requirements>) => {
    const at = runIn(resolver, effect);

    if (Option.isSome(scope) && isToolUse(input)) {
      return atTouchedFiles(resolver, scope.value)(input, answer, at);
    }

    return Effect.flatMap(rootFor(resolver, scope, input), (root) => {
      return Option.match(root, {
        onNone: () => {
          return Effect.succeed(answer.absent);
        },
        onSome: at,
      });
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
        return atRoots(input, RUN_ANSWER, run(input));
      },
    };

    if (Predicate.isUndefined(afterVerdict)) {
      return placed;
    }

    return {
      ...placed,
      afterVerdict: (input, verdict) => {
        return atRoots(input, AFTER_VERDICT_ANSWER, afterVerdict(input, verdict));
      },
    };
  };
};
