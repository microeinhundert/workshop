import { Context, Effect, FileSystem, Function, Layer, Option } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { optionalVariable } from '#src/shared/api/environment-variable.ts';
import { gitHubConnection } from '#src/shared/api/github-connection.ts';
import { gitHubIdentity } from '#src/shared/api/github-identity.ts';
import { gitHubOverRest } from '#src/shared/api/github-live.ts';
import { UploadClient } from '#src/shared/api/github-upload-client.ts';
import type { AssetAlreadyExists, GitHubRequestFailed, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type {
  AssetUpload,
  Deployment,
  DeploymentRequest,
  DeploymentStatus,
  GitHubRelease,
  PullRequest,
  PullRequestDraft,
  PullRequestText,
  ReleaseAsset,
  ReleaseDraft,
  ReleasePublication,
  TagRef,
  UploadProgress,
  WorkflowDispatch,
} from '#src/shared/model/github-records.ts';
import type { Environment, EnvironmentProtection, PagesSource, RefPolicy, Reviewer, StoredRefPolicy, Visibility } from '#src/shared/model/github-settings.ts';

/**
 * What release-kit reads and writes on the GitHub repository it releases from, each operation one REST call or a
 * listing of them (drafts are found by listing, since GitHub's lookup by tag sees published releases only).
 */
export interface GitHubPort {
  /**
   * Adds a ref an environment with custom ref policies accepts
   * (`POST /environments/{name}/deployment-branch-policies`).
   */
  readonly addRefPolicy: (environment: string, policy: RefPolicy) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * Closes an open pull request, its body set to the given text, which says why (`PATCH /pulls/<number>`).
   */
  readonly closePullRequest: (number: number, body: string) => Effect.Effect<PullRequest, GitHubRequestFailed>;
  /**
   * Creates a Deployment with no status yet (`POST /deployments`, `auto_merge: false`, `required_contexts: []`).
   */
  readonly createDeployment: (request: DeploymentRequest) => Effect.Effect<Deployment, GitHubRequestFailed>;
  /**
   * Adds a status to a Deployment (`POST /deployments/{id}/statuses`); a `success` makes GitHub add `inactive` to the
   * environment's earlier successful Deployments (`auto_inactive`).
   */
  readonly createDeploymentStatus: (deployment: number, status: DeploymentStatus) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * Opens a pull request (`POST /pulls`).
   */
  readonly createPullRequest: (draft: PullRequestDraft) => Effect.Effect<PullRequest, GitHubRequestFailed>;
  /**
   * Creates a GitHub Release, which GitHub accepts more than once on the
   * same tag: the step probes first, inside the target's concurrency group.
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
   * Deletes a release's asset by its id (`DELETE /releases/assets/{id}`); one already gone counts as deleted.
   */
  readonly deleteAsset: (asset: number) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * Deletes an environment with its Deployments (`DELETE /environments/{name}`); an admin's token only.
   */
  readonly deleteEnvironment: (name: string) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * Deletes a GitHub Release, keeping its tag (`DELETE /releases/{id}`).
   */
  readonly deleteRelease: (release: number) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * The Deployments of an environment (`<project>/<lane>`), each with its statuses, newest first.
   */
  readonly deployments: (environment: string) => Effect.Effect<readonly Deployment[], GitHubRequestFailed>;
  /**
   * Starts a manual run of a workflow on a branch (`POST /actions/workflows/{workflow}/dispatches`).
   */
  readonly dispatchWorkflow: (dispatch: WorkflowDispatch) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * Writes a release's asset of a name to a file
   * (`GET /releases/assets/{id}`): a Pages site build a deployment unpacks.
   */
  readonly downloadAsset: (release: number, name: string, file: string) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * Turns on immutable releases for the repository (`PUT /immutable-releases`); an admin's token only.
   */
  readonly enableImmutableReleases: Effect.Effect<void, GitHubRequestFailed>;
  /**
   * The repository's environments, each with its required reviewers and the refs it accepts.
   */
  readonly environments: Effect.Effect<readonly Environment[], GitHubRequestFailed>;
  /**
   * Whether the repository's releases are immutable once published (`GET /immutable-releases`, 404 where they are not).
   */
  readonly immutableReleases: Effect.Effect<boolean, GitHubRequestFailed>;
  /**
   * The open pull requests from a branch of the repository (`GET /pulls?head=<owner>:<branch>&state=open`).
   */
  readonly openPullRequests: (head: string) => Effect.Effect<readonly PullRequest[], GitHubRequestFailed>;
  /**
   * How GitHub Pages builds the repository's site (`GET /pages`, its
   * `build_type`), none where the repository has no Pages site (404).
   */
  readonly pagesSource: Effect.Effect<Option.Option<PagesSource>, GitHubRequestFailed>;
  /**
   * The address the repository's GitHub Pages site is served at (`GET /pages`, its `html_url`), whose path is the base
   * path a site is built under; fails where the repository has no Pages site.
   */
  readonly pagesUrl: Effect.Effect<string, GitHubRequestFailed>;
  /**
   * Publishes a draft GitHub Release (`PATCH /releases/{id}` with `draft: false`), `make_latest` explicit.
   */
  readonly publishRelease: (release: number, publication: ReleasePublication) => Effect.Effect<GitHubRelease, GitHubRequestFailed>;
  /**
   * Creates an environment or sets its reviewers and whether it accepts only its custom ref policies
   * (`PUT /environments/{name}`); an admin's token only.
   */
  readonly putEnvironment: (name: string, protection: EnvironmentProtection) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * The custom ref policies an environment holds (`GET /environments/{name}/deployment-branch-policies`), also those
   * GitHub keeps while the environment accepts the protected branches.
   */
  readonly refPolicies: (environment: string) => Effect.Effect<readonly StoredRefPolicy[], GitHubRequestFailed>;
  /**
   * The GitHub Releases on a tag, drafts included.
   */
  readonly releases: (tag: string) => Effect.Effect<readonly GitHubRelease[], GitHubRequestFailed>;
  /**
   * Removes a ref policy of an environment by its id (`DELETE /environments/{name}/deployment-branch-policies/{id}`).
   */
  readonly removeRefPolicy: (environment: string, policy: number) => Effect.Effect<void, GitHubRequestFailed>;
  /**
   * The repository release-kit releases from, as `owner/name`: `GITHUB_REPOSITORY` in a
   * job, and on a maintainer's machine, where it is not set, the checkout's `origin`.
   */
  readonly repository: Effect.Effect<string, GitHubRequestFailed>;
  /**
   * The workflow file a run of the repository ran (`GET /actions/runs/{id}`,
   * its `path`), such as `.github/workflows/widgets-release.yml`.
   */
  readonly runWorkflow: (run: string) => Effect.Effect<string, GitHubRequestFailed>;
  /**
   * The names of the Actions secrets the repository's jobs can read: its own and its organization's shared with it.
   */
  readonly secretNames: Effect.Effect<readonly string[], GitHubRequestFailed>;
  /**
   * The tag of the given name, none where the repository lacks it.
   */
  readonly tag: (name: string) => Effect.Effect<Option.Option<TagRef>, GitHubRequestFailed>;
  /**
   * Sets an open pull request's title and body (`PATCH /pulls/<number>`).
   */
  readonly updatePullRequest: (number: number, text: PullRequestText) => Effect.Effect<PullRequest, GitHubRequestFailed>;
  /**
   * Uploads a file of any size to a release, once, and checks that GitHub recorded what was sent, deleting the asset
   * and failing where it did not; fails `AssetAlreadyExists` where the release has an asset of that name, whole or
   * not. `onProgress` is told of the bytes sent so far after each piece of the file, which the next piece waits for.
   */
  readonly uploadAsset: (release: number, upload: AssetUpload, onProgress?: (progress: UploadProgress) => Effect.Effect<void>) => Effect.Effect<ReleaseAsset, AssetAlreadyExists | GitHubRequestFailed>;
  /**
   * The person the token belongs to (`GET /user`), as a reviewer.
   */
  readonly viewer: Effect.Effect<Reviewer, GitHubRequestFailed>;
  /**
   * Who can see the repository.
   */
  readonly visibility: Effect.Effect<Visibility, GitHubRequestFailed>;
}

/**
 * GitHub's REST API at `GITHUB_API_URL` (GitHub's own where it is not set), with the workflow token (`GITHUB_TOKEN`)
 * for the repository `GITHUB_REPOSITORY` names; on a maintainer's machine (outside a GitHub Actions job), where
 * these are not set, with `gh`'s token (`gh auth token`) for the repository of the checkout's `origin`. Each
 * operation reads the repository, since a missing one is a failure the command reports.
 */
const make = Effect.gen(function* () {
  const httpClient = yield* HttpClient.HttpClient;
  const uploadClient = yield* UploadClient;
  const fileSystem = yield* FileSystem.FileSystem;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const apiUrl = yield* optionalVariable('GITHUB_API_URL');
  const identity = yield* gitHubIdentity(childProcessSpawner);

  const connection = gitHubConnection({
    ...identity,
    apiUrl: Option.getOrElse(apiUrl, Function.constant('https://api.github.com')),
    httpClient,
    uploadClient,
  });

  return gitHubOverRest(connection, fileSystem);
});

/**
 * GitHub, as the repository's tags, Releases and Deployments. `GitHub.layerNoDeps` is its REST API with the workflow
 * token (`src/shared/api/github-live.ts`), over the HTTP clients, file system and process spawner it is given; tests
 * run against its fake over the in-memory world (`tests/helpers/fake-github.ts`), and the contract suite runs both.
 */
export class GitHub extends Context.Service<GitHub, GitHubPort>()('@microeinhundert/release-kit/shared/api/github', {
  make,
}) {
  /**
   * GitHub's REST API, over the HTTP clients, file system and process spawner the
   * layer is given; the spawner runs `gh` and `git` on a maintainer's machine.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
