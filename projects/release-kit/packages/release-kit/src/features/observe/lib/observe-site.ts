import { Array, Effect } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';
import { manifestVersion, READ_CONCURRENCY, tagFact, wellFormedVersion } from '#src/features/observe/lib/observed-facts.ts';
import type { ObservedSite } from '#src/features/observe/model/observed-state.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';

/**
 * Checks every version observed of a Pages target ({@link wellFormedVersion}): its manifest's and its lane
 * Deployments'.
 */
const wellFormedSite = Effect.fn('wellFormedSite')(function* (observed: ObservedSite) {
  yield* wellFormedVersion(observed.workspace, 'its manifest')(observed.version);

  yield* Effect.forEach(
    observed.deployments,
    (deployment) => {
      return wellFormedVersion(observed.workspace, 'its lane Deployments')(deployment.payload.version);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A Pages target's release facts at its manifest's version (its tag and the GitHub Releases on it) and its Deployments
 * in the Project's lanes, each version they name checked ({@link wellFormedVersion}).
 */
const observeSite = Effect.fn('observeSite')(function* (target: Target, workspace: Workspace, deployments: readonly Deployment[]) {
  const gitHub = yield* GitHub;
  const version = yield* manifestVersion(target, workspace);
  const name = releaseTag(target, version);

  const facts = yield* Effect.all(
    {
      releases: gitHub.releases(name),
      tag: gitHub.tag(name),
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  const observed: ObservedSite = {
    deployments: Array.filter(deployments, (deployment) => {
      return deployment.payload.target === workspace.name;
    }),
    kind: 'pages',
    releases: facts.releases,
    tag: tagFact(name, facts.tag),
    version,
    workspace: workspace.name,
  };

  yield* wellFormedSite(observed);

  return observed;
});

/**
 * The release facts of each Pages target ({@link observeSite}), read with bounded concurrency.
 */
export const observeSites = Effect.fn('observeSites')(function* (targets: readonly TargetWorkspace[], deployments: readonly Deployment[]) {
  return yield* Effect.forEach(
    Array.filter(targets, ({ target }) => {
      return target.kind === 'pages';
    }),
    ({ target, workspace }) => {
      return observeSite(target, workspace, deployments);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );
});
