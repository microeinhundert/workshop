import { Context, type Effect, type Option } from 'effect';

import type { AssetAlreadyExists, GitHubRequestFailed, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { AssetUpload, Deployment, GitHubRelease, PullRequest, PullRequestDraft, PullRequestText, ReleaseAsset, ReleaseDraft, TagRef } from '#src/shared/model/github-records.ts';

/**
 * What release-kit reads and writes on the GitHub repository it releases from, each operation one REST call or a
 * listing of them (drafts are found by listing, since GitHub's lookup by tag sees published releases only).
 */
export interface GitHubPort {
  /**
   * Opens a pull request (`POST /pulls`).
   */
  readonly createPullRequest: (draft: PullRequestDraft) => Effect.Effect<PullRequest, GitHubRequestFailed>;
  /**
   * Creates a GitHub Release, which GitHub accepts more than once on the same tag: the step probes first, inside
   * the target's concurrency group.
   */
  readonly createRelease: (draft: ReleaseDraft) => Effect.Effect<GitHubRelease, GitHubRequestFailed>;
  /**
   * Creates a lightweight tag on a commit (`POST /git/refs`); fails `TagAlreadyExists` where the tag is there.
   */
  readonly createTag: (tag: TagRef) => Effect.Effect<void, GitHubRequestFailed | TagAlreadyExists>;
  /**
   * The repository's default branch, the one whose pushes release.
   */
  readonly defaultBranch: Effect.Effect<string, GitHubRequestFailed>;
  /**
   * The Deployments of an environment (`<project>/<lane>`), each with its statuses, newest first.
   */
  readonly deployments: (environment: string) => Effect.Effect<readonly Deployment[], GitHubRequestFailed>;
  /**
   * The open pull requests from a branch of the repository (`GET /pulls?head=<owner>:<branch>&state=open`).
   */
  readonly openPullRequests: (head: string) => Effect.Effect<readonly PullRequest[], GitHubRequestFailed>;
  /**
   * The GitHub Releases on a tag, drafts included.
   */
  readonly releases: (tag: string) => Effect.Effect<readonly GitHubRelease[], GitHubRequestFailed>;
  /**
   * The tag of the given name, none where the repository lacks it.
   */
  readonly tag: (name: string) => Effect.Effect<Option.Option<TagRef>, GitHubRequestFailed>;
  /**
   * Sets an open pull request's title and body (`PATCH /pulls/<number>`).
   */
  readonly updatePullRequest: (number: number, text: PullRequestText) => Effect.Effect<PullRequest, GitHubRequestFailed>;
  /**
   * Uploads a file to a release; fails `AssetAlreadyExists` where the release has an asset of that name.
   */
  readonly uploadAsset: (release: number, upload: AssetUpload) => Effect.Effect<ReleaseAsset, AssetAlreadyExists | GitHubRequestFailed>;
}

/**
 * GitHub, as the repository's tags, Releases and Deployments. The live layer (REST over `fetch` with the workflow
 * token) comes with the live platform services; tests run against its fake over the in-memory world (`tests/helpers/fake-github.ts`).
 */
export class GitHub extends Context.Service<GitHub, GitHubPort>()('@microeinhundert/release-kit/shared/api/github') {}
