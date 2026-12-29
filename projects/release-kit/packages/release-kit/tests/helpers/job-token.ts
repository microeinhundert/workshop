import { Array, Effect, Predicate, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { grants, type ShippedJob } from '#tests/helpers/shipped-jobs.ts';
import type { PortOverrides } from '#tests/helpers/world-services.ts';

/**
 * How GitHub answers an operation the job's token is not granted:
 * the request fails, naming the permission the job lacks.
 */
const refused = (operation: string, permission: string) => {
  return Effect.failSync(() => {
    return GitHubRequestFailed.make({
      fix: `Give the job \`${permission}\` in the reusable workflow.`,
      message: `Resource not accessible by integration: ${operation} needs \`${permission}\`, which the job's token lacks.`,
      reason: GitHubRefused.make({
        status: 403,
      }),
    });
  });
};

/**
 * What a token without `contents: write` makes of GitHub: no tag or GitHub Release is written, and the Releases on a
 * tag read without the drafts, which only a token that writes contents lists.
 */
const withoutContentsWrite = (gitHub: GitHubPort): Partial<GitHubPort> => {
  return {
    createRelease: () => {
      return refused('createRelease', 'contents: write');
    },
    createTag: () => {
      return refused('createTag', 'contents: write');
    },
    deleteAsset: () => {
      return refused('deleteAsset', 'contents: write');
    },
    deleteRelease: () => {
      return refused('deleteRelease', 'contents: write');
    },
    publishRelease: () => {
      return refused('publishRelease', 'contents: write');
    },
    releases: (tag) => {
      return Effect.map(gitHub.releases(tag), Array.filter(Predicate.not(Struct.get('draft'))));
    },
    uploadAsset: () => {
      return refused('uploadAsset', 'contents: write');
    },
  };
};

/**
 * What a token without `deployments: write` makes of GitHub: no Deployment or status is written.
 */
const WITHOUT_DEPLOYMENTS_WRITE: Partial<GitHubPort> = {
  createDeployment: () => {
    return refused('createDeployment', 'deployments: write');
  },
  createDeploymentStatus: () => {
    return refused('createDeploymentStatus', 'deployments: write');
  },
};

/**
 * What a token without `deployments: read` makes of GitHub: no Deployment is read.
 */
const WITHOUT_DEPLOYMENTS_READ: Partial<GitHubPort> = {
  deployments: () => {
    return refused('deployments', 'deployments: read');
  },
};

/**
 * What a token without `pages: read` makes of GitHub: the repository's Pages configuration is not read.
 */
const WITHOUT_PAGES_READ: Partial<GitHubPort> = {
  pagesSource: refused('pagesSource', 'pages: read'),
  pagesUrl: refused('pagesUrl', 'pages: read'),
};

/**
 * The replacements a permission the job lacks makes, none where the job is granted it.
 */
const unless = (granted: boolean, replacements: Partial<GitHubPort>): Partial<GitHubPort> => {
  if (granted) {
    return {};
  }

  return replacements;
};

/**
 * What a job of the reusable workflow sees of GitHub through its token: every operation of the
 * world's GitHub its `permissions` grant, and a refusal of each they do not (its contents,
 * Deployments and Pages configuration; a token that only reads contents also sees no draft GitHub
 * Release). A job whose code writes what its permissions do not grant fails as it does on GitHub.
 */
export const jobToken = (world: FakeWorld, job: ShippedJob): PortOverrides => {
  const gitHub = fakeGitHub(world);

  return {
    github: {
      ...unless(grants(job, 'contents', 'write'), withoutContentsWrite(gitHub)),
      ...unless(grants(job, 'deployments', 'write'), WITHOUT_DEPLOYMENTS_WRITE),
      ...unless(grants(job, 'deployments', 'read'), WITHOUT_DEPLOYMENTS_READ),
      ...unless(grants(job, 'pages', 'read'), WITHOUT_PAGES_READ),
    },
  };
};
