import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option, Path, Predicate } from 'effect';

import type { PagesTarget, ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { downloadSite } from '#src/features/kinds/lib/site-download.ts';
import { pagesBasePath, siteAssetName, siteHandle } from '#src/features/kinds/model/target-kind.ts';
import { newestState, signOffDescription } from '#src/features/observe/model/deployments.ts';
import { newestDeployment, openDeployment } from '#src/features/plan/model/lane-history.ts';
import { releasesFiles } from '#src/features/plan/model/release-lanes.ts';
import type { SiteDeploy } from '#src/features/plan/model/site-deploy.ts';
import type { SiteRelease } from '#src/features/plan/model/site-plan.ts';
import { githubReleaseStep } from '#src/features/steps/lib/github-release-step.ts';
import { advance, historyOf, laneDeployments, openOrNewDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import { tagStep } from '#src/features/steps/lib/tag-step.ts';
import { type BuiltArtifact, requireBuiltArtifact, type SiteArtifact } from '#src/features/steps/model/artifact.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';
import { SiteAssetMissing } from '#src/features/steps/model/step-failures.ts';
import { releaseBody } from '#src/features/workspaces/api/release-body.ts';
import { currentRun } from '#src/shared/api/current-run.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Site, type SiteBuilder } from '#src/shared/api/site.ts';
import { carriesAsset, type GitHubRelease } from '#src/shared/model/github-records.ts';
import { SiteCommandFailed } from '#src/shared/model/site-failures.ts';

/**
 * A Pages target with its workspace and the repository's root it is in.
 */
export interface SiteWorkspace {
  readonly root: string;
  readonly target: PagesTarget;
  readonly workspace: Workspace;
}

/**
 * A Project's configuration with the folder of the Pages target's workspace, whose changelog a release reads.
 */
export interface SiteFolder {
  readonly config: ReleaseConfig;
  readonly folder: string;
}

/**
 * The base path GitHub Pages serves the repository's site under, read from its Pages configuration, never from a lane.
 */
const basePath = Effect.fn('basePath')(function* () {
  const gitHub = yield* GitHub;
  const url = yield* gitHub.pagesUrl;

  return yield* Effect.fromOption(pagesBasePath(url), () => {
    return SiteCommandFailed.make({
      fix: "Check the repository's GitHub Pages settings, then rerun the job.",
      message: `GitHub Pages serves the repository at ${url}, which is no address release-kit can read a base path from.`,
    });
  });
});

/**
 * What builds a Pages target's site: its `buildScript`, else its
 * `buildTask`, the turbo task `build` when it names neither.
 */
const builderOf = ({ buildScript, buildTask = 'build' }: PagesTarget): SiteBuilder => {
  if (Predicate.isUndefined(buildScript)) {
    return {
      kind: 'task',
      name: buildTask,
    };
  }

  return {
    kind: 'script',
    name: buildScript,
  };
};

/**
 * The `Build` step of a Pages target: its build ({@link builderOf}) under the base path GitHub Pages serves the site
 * at, then its output folder packed into the site's tarball in the workspace's folder. A build has no durable fact to
 * probe; the release attaches this tarball, and every deployment unpacks the release's.
 */
export const buildSite = Effect.fn('buildSite')(function* ({ root, target, workspace }: SiteWorkspace, release: SiteRelease) {
  const site = yield* Site;
  const path = yield* Path.Path;
  const folder = path.join(root, workspace.folder);
  const output = path.join(folder, target.outputDirectory);
  const file = path.join(folder, siteAssetName(release.workspace, release.version));

  yield* site.build({
    basePath: yield* basePath(),
    builder: builderOf(target),
    folder,
    output,
    root,
    workspace: release.workspace,
  });

  yield* site.archive(output, file);

  const artifact: SiteArtifact = {
    commit: release.commit,
    kind: 'pages',
    site: {
      file,
    },
    version: release.version,
    workspace: release.workspace,
  };

  return artifact;
});

/**
 * The published GitHub Release on a tag that carries a version's site build whole, none where none does.
 */
const releaseWithSite = (releases: readonly GitHubRelease[], workspace: string, version: string) => {
  const name = siteAssetName(workspace, version);

  return Array.findFirst(releases, (release) => {
    return !release.draft && carriesAsset(release, name);
  });
};

/**
 * The `Tag` and `GitHubRelease` steps of a Pages release: the tag on the released commit, then one GitHub
 * Release on it with the changelog entry and the site's tarball attached, published in the same run (Pages
 * has no platform approval to wait for), `make_latest` only where the Project claims it and the release is
 * no prerelease. Beside a `files` target it stays a draft, which the release job publishes once it carries
 * the files as well. Probe: the tag, then a published release carrying the site build, which needs no
 * artifact; the build's artifact is required only where the release still lacks it (`requireBuiltArtifact`).
 */
export const releaseSite = Effect.fn('releaseSite')(function* ({ config, folder }: SiteFolder, release: SiteRelease, artifacts: readonly BuiltArtifact[]) {
  const gitHub = yield* GitHub;

  yield* tagStep(release);

  const found = yield* gitHub.releases(release.tag);

  if (Option.isSome(releaseWithSite(found, release.workspace, release.version))) {
    return;
  }

  const built = yield* Effect.fromResult(requireBuiltArtifact(artifacts, 'pages', release));
  const body = yield* releaseBody(folder, release.version);

  const made = yield* githubReleaseStep(
    release,
    {
      file: built.site.file,
      name: siteAssetName(release.workspace, release.version),
    },
    body,
  );

  if (made.draft && !releasesFiles(config, release.workspace)) {
    yield* gitHub.publishRelease(made.id, {
      makeLatest: claimsLatest(config, release),
      prerelease: release.prerelease,
    });
  }
});

/**
 * The Deployment a site deployment goes on with or makes
 * ({@link openOrNewDeployment}), its handle the release asset it deploys.
 */
const siteDeployment = (config: ReleaseConfig, deploy: SiteDeploy) => {
  return openOrNewDeployment(config, deploy, siteHandle(deploy.tag, deploy.workspace, deploy.version));
};

/**
 * The `Deploy` step of a site into a lane with approval, where environment reviewers
 * are not available: the run stops before the lane, its Deployment `pending` and naming
 * the manual run that is the sign-off. Probe: the Deployment and its newest status.
 */
export const awaitSiteSignOff = Effect.fn('awaitSiteSignOff')(function* (config: ReleaseConfig, deploy: SiteDeploy) {
  const deployment = yield* siteDeployment(config, deploy);

  yield* advance(deployment, 'pending', signOffDescription(deploy));
});

/**
 * The published GitHub Release on a site deployment's tag that carries its site build, refused where there is none (a
 * version released before release-kit built Pages sites; a deployment never rebuilds).
 */
const readSiteRelease = Effect.fn('readSiteRelease')(function* (deploy: SiteDeploy) {
  const gitHub = yield* GitHub;
  const releases = yield* gitHub.releases(deploy.tag);
  const release = releaseWithSite(releases, deploy.workspace, deploy.version);

  if (Option.isNone(release)) {
    return yield* SiteAssetMissing.make({
      fix: 'Deploy a version whose release release-kit made, or release a new version.',
      message: `${deploy.workspace} ${deploy.version} has no site build (${siteAssetName(deploy.workspace, deploy.version)}) on a published GitHub Release on ${deploy.tag}, as a version released before release-kit built Pages sites has none: release-kit deploys a release's site build and never rebuilds, so it cannot deploy it to ${deploy.lane}.`,
    });
  }

  return release.value;
});

/**
 * Downloads a release's site build of a name, checked against the digest GitHub
 * recorded at its upload, and unpacks it into `out`, the tarball written beside it.
 */
const unpackSite = Effect.fn('unpackSite')(function* (release: GitHubRelease, name: string, out: string) {
  const site = yield* Site;
  const file = `${out}.tar.gz`;

  yield* downloadSite(release, name, file);
  yield* site.extract(file, out);
});

/**
 * The first half of a site's `Deploy` step, before the workflow hands the site to GitHub Pages: the published GitHub
 * Release on the version's tag that carries its site build ({@link readSiteRelease}), its site build downloaded and
 * unpacked into `out`, which the workflow uploads with `actions/upload-pages-artifact` and deploys with
 * `actions/deploy-pages` in the `github-pages` environment; then the lane's Deployment `in_progress`. A download or
 * unpack that fails leaves no Deployment `in_progress` behind, which no later step of the job would close.
 */
export const prepareSiteDeploy = Effect.fn('prepareSiteDeploy')(function* (config: ReleaseConfig, deploy: SiteDeploy, out: string) {
  const name = siteAssetName(deploy.workspace, deploy.version);
  const release = yield* readSiteRelease(deploy);
  yield* unpackSite(release, name, out);
  const deployment = yield* siteDeployment(config, deploy);

  yield* advance(deployment, 'in_progress', `Deploying ${name} to GitHub Pages.`);
});

/**
 * The second half of a site's `Deploy` step, once GitHub Pages serves the site: the
 * lane's Deployment of the version `success`, which makes it the lane's intended
 * release. Probe: the newest Deployment of the version there, done at `success`.
 */
export const finishSiteDeploy = Effect.fn('finishSiteDeploy')(function* (config: ReleaseConfig, deploy: SiteDeploy) {
  const deployments = yield* laneDeployments(config, deploy);
  const newest = newestDeployment(deployments, historyOf(config, deploy), deploy.version);

  if (
    Option.exists(newest, (deployment) => {
      return Option.contains(newestState(deployment), 'success');
    })
  ) {
    return;
  }

  const deployment = yield* siteDeployment(config, deploy);

  yield* advance(deployment, 'success', `Deployed to GitHub Pages from ${siteHandle(deploy.tag, deploy.workspace, deploy.version)}.`);
});

/**
 * The end of a site's `Deploy` step where the workflow's GitHub Pages steps failed: the lane's
 * open Deployment of the version marked `failure`, a plain failure (no rejection), which the
 * next run deploys again rather than leave it `in_progress`; nothing where none is open.
 */
export const failSiteDeploy = Effect.fn('failSiteDeploy')(function* (config: ReleaseConfig, deploy: SiteDeploy) {
  const deployments = yield* laneDeployments(config, deploy);
  const open = openDeployment(deployments, historyOf(config, deploy), deploy.version);
  const run = yield* currentRun;

  yield* Effect.forEach(
    Option.toArray(open),
    (deployment) => {
      return advance(deployment, 'failure', `GitHub Pages did not deploy the site in run ${run}; the next run deploys it again.`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
