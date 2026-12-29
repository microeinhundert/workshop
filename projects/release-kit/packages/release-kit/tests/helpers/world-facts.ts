import { Record, Struct } from 'effect';

import type { World } from '#tests/helpers/fake-world.ts';

/**
 * The durable facts of a world, what a run leaves for the next: the pending changesets, the workspaces'
 * versions, the branches pushed, the open and closed pull requests, tags, Releases (and which is the
 * latest), Deployments, manual runs started, the registry's versions and dist-tags (by status, dist-tag
 * and commit, not by the integrity a rebuild changes or the stage id), the site GitHub Pages serves,
 * and the repository's settings. Counters, cut-offs, runs and runner reports are not facts.
 */
export const worldFacts = (world: World) => {
  return {
    branches: world.branches,
    changesets: world.changesets,
    closedPullRequests: world.closedPullRequests,
    deployments: world.deployments,
    dispatches: world.dispatches,
    distTags: world.distTags,
    latest: world.latest,
    pages: world.pages,
    pullRequests: world.pullRequests,
    registry: Record.map(world.registry, (versions) => {
      return Record.map(versions, Struct.pick(['distTag', 'gitHead', 'status']));
    }),
    releases: world.releases,
    settings: world.settings,
    tags: world.tags,
    workspaces: world.workspaces,
  };
};
