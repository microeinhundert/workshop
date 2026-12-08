import type { FileSystem } from 'effect';

import { createDeployment, createDeploymentStatus, deleteRelease, dispatchWorkflow, publishRelease, runWorkflow } from '#src/shared/api/github-approval.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { addRefPolicy, deleteEnvironment, environmentsOf, putEnvironment, removeRefPolicy } from '#src/shared/api/github-environments.ts';
import { createPullRequest, openPullRequests, updatePullRequest } from '#src/shared/api/github-pulls.ts';
import { defaultBranch, deploymentsOf, releasesOn, tagNamed } from '#src/shared/api/github-reads.ts';
import { enableImmutableReleases, immutableReleasesOf, secretNamesOf, viewerOf, visibilityOf } from '#src/shared/api/github-settings.ts';
import { createRelease, createTag, uploadAsset } from '#src/shared/api/github-writes.ts';
import type { GitHubPort } from '#src/shared/api/github.ts';

/**
 * GitHub over its REST API with the connection's token. Every operation names what it was doing and the permission it
 * needs, so that a refusal's fix says which `permissions` entry to grant; a GitHub that cannot answer now is retried
 * on the bounded transient schedule.
 */
export const gitHubOverRest = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem): GitHubPort => {
  return {
    addRefPolicy: addRefPolicy(connection),
    createDeployment: createDeployment(connection),
    createDeploymentStatus: createDeploymentStatus(connection),
    createPullRequest: createPullRequest(connection),
    createRelease: createRelease(connection),
    createTag: createTag(connection),
    defaultBranch: defaultBranch(connection),
    deleteEnvironment: deleteEnvironment(connection),
    deleteRelease: deleteRelease(connection),
    deployments: deploymentsOf(connection),
    dispatchWorkflow: dispatchWorkflow(connection),
    enableImmutableReleases: enableImmutableReleases(connection),
    environments: environmentsOf(connection),
    immutableReleases: immutableReleasesOf(connection),
    openPullRequests: openPullRequests(connection),
    publishRelease: publishRelease(connection),
    putEnvironment: putEnvironment(connection),
    releases: releasesOn(connection),
    removeRefPolicy: removeRefPolicy(connection),
    runWorkflow: runWorkflow(connection),
    secretNames: secretNamesOf(connection),
    tag: tagNamed(connection),
    updatePullRequest: updatePullRequest(connection),
    uploadAsset: uploadAsset(connection, fileSystem),
    viewer: viewerOf(connection),
    visibility: visibilityOf(connection),
  };
};
