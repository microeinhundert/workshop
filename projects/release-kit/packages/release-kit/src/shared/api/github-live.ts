import type { FileSystem } from 'effect';

import { createPullRequest, openPullRequests, updatePullRequest } from '#src/shared/api/github-pulls.ts';
import { defaultBranch, deploymentsOf, releasesOn, tagNamed } from '#src/shared/api/github-reads.ts';
import type { GitHubConnection } from '#src/shared/api/github-rest.ts';
import { createRelease, createTag, uploadAsset } from '#src/shared/api/github-writes.ts';
import type { GitHubPort } from '#src/shared/api/github.ts';

/**
 * GitHub over its REST API with the connection's token. Every operation names what it was doing and the permission it
 * needs, so that a refusal's fix says which `permissions` entry to grant; a GitHub that cannot answer now is retried
 * on the bounded transient schedule.
 */
export const gitHubOverRest = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem): GitHubPort => {
  return {
    createPullRequest: createPullRequest(connection),
    createRelease: createRelease(connection),
    createTag: createTag(connection),
    defaultBranch: defaultBranch(connection),
    deployments: deploymentsOf(connection),
    openPullRequests: openPullRequests(connection),
    releases: releasesOn(connection),
    tag: tagNamed(connection),
    updatePullRequest: updatePullRequest(connection),
    uploadAsset: uploadAsset(connection, fileSystem),
  };
};
