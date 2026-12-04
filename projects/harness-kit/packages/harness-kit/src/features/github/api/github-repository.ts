import { Effect, Function, MutableHashMap, Option, String } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { ForgeTarget } from '#src/features/forge/model/forge-target.ts';
import { type GhEndpoint, type GhRequest, runGh } from '#src/features/github/api/gh-run.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callFailureFields, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';

/**
 * What an inferred repository reads as: `owner/name`.
 */
const REPOSITORY = /^[^/\s]+\/[^/\s]+$/u;

/**
 * The operation a repository inference is made for.
 */
const OPERATION = 'repo_resolve';

/**
 * Where a forge call works: the repository its configuration names, if any, and how `gh` is reached.
 */
export interface RepositorySource {
  readonly endpoint: GhEndpoint;
  readonly repository: Option.Option<string>;
}

/**
 * The setup failure of a working copy whose repository cannot be inferred, which a Policy reads as "no forge".
 */
const unresolved = (folder: Option.Option<string>, problem: string) => {
  const where = Option.getOrElse(folder, Function.constant('the working directory'));

  return ExternalSetupFailed.make(callFailureFields('gh', OPERATION, `the repository of ${where} cannot be inferred: ${problem}`));
};

/**
 * The repository `gh` infers for a working copy, as it does for its own commands: `GH_REPO`, else the default of `gh
 * repo set-default`, else the GitHub remote. Any failure, such as a remote that is not GitHub, is a setup failure.
 */
const inferRepository = (endpoint: GhEndpoint, folder: Option.Option<string>) => {
  const request: GhRequest = {
    args: ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'],
    cwd: folder,
    input: Option.none(),
  };

  return runGh(
    {
      host: Option.none(),
      timeout: endpoint.timeout,
    },
    OPERATION,
    request,
  ).pipe(
    Effect.mapBoth({
      onFailure: (failure) => {
        return unresolved(folder, failure.message);
      },
      onSuccess: String.trim,
    }),
    Effect.filterOrFail(
      (name) => {
        return REPOSITORY.test(name);
      },
      () => {
        return unresolved(folder, 'gh printed no repository');
      },
    ),
  );
};

/**
 * The resolver of a forge's repository for the calls of one hook call: the repository the call's {@link ForgeTarget}
 * names, else the configured one, else the one `gh` infers in the call's working copy (the target's folder, else the
 * Policy's root, else the process's own), asked once for each working copy.
 */
export const repositoryResolver = (source: RepositorySource) => {
  const inferences = MutableHashMap.empty<string, Effect.Effect<string, ExternalSetupFailed, ChildProcessSpawner.ChildProcessSpawner>>();

  /**
   * The repository of a working copy, inferred the first time it is asked for: the cached inference is built first and
   * stored in one step, so concurrent callers for the same folder share the first one's inference.
   */
  const inferredIn = Effect.fnUntraced(function* (folder: Option.Option<string>) {
    const key = Option.getOrElse(folder, Function.constant(''));
    const fresh = yield* Effect.cached(inferRepository(source.endpoint, folder));

    const entry = yield* Effect.sync(() => {
      return Option.getOrElse(MutableHashMap.get(inferences, key), () => {
        MutableHashMap.set(inferences, key, fresh);

        return fresh;
      });
    });

    return yield* entry;
  });

  /**
   * The repository of the call that runs the effect.
   */
  return Effect.fnUntraced(function* () {
    const target = yield* Effect.service(ForgeTarget);

    if (Option.isSome(target.repository)) {
      return target.repository.value;
    }

    if (Option.isSome(source.repository)) {
      return source.repository.value;
    }

    const root = yield* Effect.serviceOption(PolicyRoot);

    const folder = Option.orElse(target.folder, () => {
      return Option.map(root, (policyRoot) => {
        return policyRoot.root;
      });
    });

    return yield* inferredIn(folder);
  });
};
