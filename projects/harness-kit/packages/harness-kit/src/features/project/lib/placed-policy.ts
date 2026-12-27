import { Array, Effect, Function, Option, type Path, Predicate } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { combinedDecision } from '#src/features/hook/model/combined-decision.ts';
import type { Policy, ProjectKindCheck } from '#src/features/hook/model/policy.ts';
import { scopeRootsFor } from '#src/features/project/lib/file-placement.ts';
import { type ConfiguredPolicy, PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import type { ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import { ProjectResolver, type ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';

/**
 * Whether the project the catalog resolves a call's repository to is of one of the given kinds, and why: a repository
 * the catalog does not list is of none. A catalog that cannot be read fails the check (`ProjectUnresolved`), so the
 * Policy's fail mode answers the call and a closed Policy stays closed.
 */
const kindCheck = (resolver: ProjectResolverApi, kinds: readonly string[]) => {
  const named = Array.join(kinds, ', ');

  return (input: HookInput): Effect.Effect<ProjectKindCheck, ProjectUnresolved> => {
    return Effect.flatMap(resolver.repositoryRoot(Option.some(input.cwd)), (root) => {
      return resolver.resolve(root).pipe(
        Effect.map((project): ProjectKindCheck => {
          if (Array.contains(kinds, project.kind)) {
            return {
              note: `the repository is of kind ${project.kind}, which projectKind ${named} names`,
              runs: true,
            };
          }

          return {
            note: `the repository is of kind ${project.kind}, not ${named}`,
            runs: false,
          };
        }),
        Effect.catchTag('NotListed', (): Effect.Effect<ProjectKindCheck> => {
          return Effect.succeed({
            note: `the project catalog does not list the repository, which projectKind ${named} needs`,
            runs: false,
          });
        }),
      );
    });
  };
};

/**
 * The folders a configured Policy works in for a call, once it runs for the call's project: a scoped Policy's by the
 * files the call touches and the session folder ({@link scopeRootsFor}), an unscoped Policy's the repository root.
 */
const scopedRoots = (resolver: ProjectResolverApi, scope: Option.Option<PolicyScope>, input: HookInput): Effect.Effect<readonly string[], never, Path.Path> => {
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
 * The folders a configured Policy works in for a call: {@link scopedRoots}, none when the Policy is limited to project
 * kinds and the repository's project is of none of them.
 */
const rootsFor = (resolver: ProjectResolverApi, where: PolicyPlace, input: HookInput): Effect.Effect<readonly string[], ProjectUnresolved, Path.Path> => {
  return Option.match(where.kinds, {
    onNone: () => {
      return scopedRoots(resolver, where.scope, input);
    },
    onSome: (check) => {
      return Effect.flatMap(check(input), (checked) => {
        if (!checked.runs) {
          return Effect.succeed(Array.empty<string>());
        }

        return scopedRoots(resolver, where.scope, input);
      });
    },
  });
};

/**
 * Where a configured Policy runs: its scope, and its check of the project's kind when it names kinds.
 */
interface PolicyPlace {
  readonly kinds: Option.Option<(input: HookInput) => Effect.Effect<ProjectKindCheck, ProjectUnresolved>>;
  readonly scope: Option.Option<PolicyScope>;
}

/**
 * Runs part of a configured Policy for a call once in each folder it works in, one after the other, with that folder
 * as its `PolicyRoot` and the resolver as its `ProjectResolver`, and combines its answers into one (from none where its
 * scope is not found or its project is of another kind).
 */
const placement = (resolver: ProjectResolverApi, where: PolicyPlace) => {
  return <Success, Failure, Requirements>(input: HookInput, combine: (answers: readonly Success[]) => Success, effect: Effect.Effect<Success, Failure, PolicyServices | Requirements>) => {
    return Effect.flatMap(rootsFor(resolver, where, input), (roots) => {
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
 * The check of a Policy's project kinds, when it names any.
 */
const kindsCheck = (resolver: ProjectResolverApi, projectKinds: readonly string[] | undefined) => {
  return Option.map(Option.fromUndefinedOr(projectKinds), (names) => {
    return kindCheck(resolver, names);
  });
};

/**
 * The field a placed Policy carries for `explain` when it is limited to project kinds: none otherwise.
 */
const checkField = (kinds: PolicyPlace['kinds']) => {
  return Option.match(kinds, {
    onNone: Function.constant({}),
    onSome: (projectKindCheck) => {
      return {
        projectKindCheck,
      };
    },
  });
};

/**
 * Places a configured Policy with the given resolver: each call first finds the folders it works in, then runs it in
 * each with that folder as its `PolicyRoot` and the resolver as its `ProjectResolver`; its `afterVerdict` likewise. A
 * scoped Policy works, for a tool call, at the nearest folder of its scope above each file the call touches (an editing
 * tool's file, a Bash command's writes), else, and for any other call, above the session folder; a call that touches
 * files in two folders of its scope runs it once in each, its Decisions combined as `mergeDecisions` weighs them, so a
 * deny in either folder refuses the call. A scoped Policy whose scope no folder holds allows without running, as the
 * reference harness's stack launcher kept a stack's hooks inert outside it. A Policy limited to project kinds
 * (`projectKinds`) runs only where the catalog resolves the repository to a project of one of them, at the repository
 * root unless it is scoped too, which then must hold as well; its `projectKindCheck` tells `explain` why it ran or not.
 * The lookup runs inside the Policy's `run`, under its timeout and fail mode, so a closed Policy stays closed. The
 * Policy keeps the other services it needs, and reads the call's paths (`Path`).
 */
export const placePolicy = (resolver: ProjectResolverApi) => {
  return <Requirements>(configured: ConfiguredPolicy<Requirements>): Policy<Path.Path | Requirements> => {
    const { afterVerdict, projectKinds, run, scope, ...rest } = configured;
    const kinds = kindsCheck(resolver, projectKinds);

    const atRoots = placement(resolver, {
      kinds,
      scope,
    });

    const placed: Policy<Path.Path | Requirements> = {
      ...rest,
      ...checkField(kinds),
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
