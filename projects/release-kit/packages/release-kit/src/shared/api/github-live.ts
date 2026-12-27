import type { FileSystem } from 'effect';

import { deleteAsset, downloadAsset, uploadAsset } from '#src/shared/api/github-assets.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { createDeployment, deploymentsOf, deploymentStatusWriterOf } from '#src/shared/api/github-deployments.ts';
import { addRefPolicy, deleteEnvironment, environmentsOf, putEnvironment, refPoliciesOf, removeRefPolicy } from '#src/shared/api/github-environments.ts';
import { pagesSourceOf, pagesUrlOf } from '#src/shared/api/github-pages.ts';
import { closePullRequest, createPullRequest, openPullRequests, updatePullRequest } from '#src/shared/api/github-pulls.ts';
import { createRelease, deleteRelease, publishRelease, releasesOn } from '#src/shared/api/github-releases.ts';
import { repositorySlugOf } from '#src/shared/api/github-rest.ts';
import { defaultBranch, enableImmutableReleases, immutableReleasesOf, secretNamesOf, viewerOf, visibilityOf } from '#src/shared/api/github-settings.ts';
import { createTag, tagNamed } from '#src/shared/api/github-tags.ts';
import { dispatchWorkflow, runWorkflow } from '#src/shared/api/github-workflows.ts';
import type { GitHubPort } from '#src/shared/api/github.ts';

/**
 * The repository's settings over GitHub's REST API: its environments with their ref policies and reviewers, immutable
 * releases, the secrets' names, the visibility and the token's person.
 */
const settingsOverRest = (connection: GitHubConnection) => {
  return {
    addRefPolicy: addRefPolicy(connection),
    deleteEnvironment: deleteEnvironment(connection),
    enableImmutableReleases: enableImmutableReleases(connection),
    environments: environmentsOf(connection),
    immutableReleases: immutableReleasesOf(connection),
    putEnvironment: putEnvironment(connection),
    refPolicies: refPoliciesOf(connection),
    removeRefPolicy: removeRefPolicy(connection),
    secretNames: secretNamesOf(connection),
    viewer: viewerOf(connection),
    visibility: visibilityOf(connection),
  };
};

/**
 * GitHub over its REST API with the connection's token. Every operation names what it was doing and the permission it
 * needs, so that a refusal's fix says which `permissions` entry to grant; a GitHub that cannot answer now is retried
 * on the bounded transient schedule.
 */
export const gitHubOverRest = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem): GitHubPort => {
  return {
    ...settingsOverRest(connection),
    closePullRequest: closePullRequest(connection),
    createDeployment: createDeployment(connection),
    createDeploymentStatus: deploymentStatusWriterOf(connection),
    createPullRequest: createPullRequest(connection),
    createRelease: createRelease(connection),
    createTag: createTag(connection),
    defaultBranch: defaultBranch(connection),
    deleteAsset: deleteAsset(connection),
    deleteRelease: deleteRelease(connection),
    deployments: deploymentsOf(connection),
    dispatchWorkflow: dispatchWorkflow(connection),
    downloadAsset: downloadAsset(connection, fileSystem),
    openPullRequests: openPullRequests(connection),
    pagesSource: pagesSourceOf(connection),
    pagesUrl: pagesUrlOf(connection),
    publishRelease: publishRelease(connection),
    releases: releasesOn(connection),
    repository: repositorySlugOf(connection),
    runWorkflow: runWorkflow(connection),
    tag: tagNamed(connection),
    updatePullRequest: updatePullRequest(connection),
    uploadAsset: uploadAsset(connection, fileSystem),
  };
};
