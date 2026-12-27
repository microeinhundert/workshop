import { Array, Effect, Function, Option, Path, Struct } from 'effect';

import type { PagesTarget, ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { awaitSiteSignOff, buildSite, failSiteDeploy, finishSiteDeploy, prepareSiteDeploy, releaseSite, type SiteFolder, type SiteWorkspace } from '#src/features/kinds/lib/pages-kind.ts';
import { declaredFiles } from '#src/features/observe/lib/observe-files.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import type { SiteDeploy } from '#src/features/plan/model/npm-lane-moves.ts';
import { isDryRun } from '#src/features/plan/model/release-event.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { SiteRelease } from '#src/features/plan/model/site-plan.ts';
import { dryRunNotice } from '#src/features/steps/lib/dry-run.ts';
import { publishWithSite } from '#src/features/steps/lib/files-settlement.ts';
import type { ReleasedProject } from '#src/features/steps/lib/release-stages.ts';
import type { BuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { type JobScope, scopedPlan, type StageRun } from '#src/features/steps/model/job-scope.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';

/**
 * The Pages target of a workspace with its workspace, in the repository's root.
 */
const siteWorkspace = Effect.fn('siteWorkspace')(function* (root: string, targets: readonly TargetWorkspace[], workspace: string) {
  const found = Array.findFirst(
    targets,
    (
      candidate,
    ): candidate is TargetWorkspace & {
      readonly target: PagesTarget;
    } => {
      return candidate.target.kind === 'pages' && candidate.target.workspace === workspace;
    },
  );

  // The plan only releases the configuration's Pages targets, which `targets` resolved one by one.
  const { target, workspace: resolved } = yield* Effect.fromOption(found).pipe(Effect.orDie);

  const site: SiteWorkspace = {
    root,
    target,
    workspace: resolved,
  };

  return site;
});

/**
 * The `Build` step of each Pages site the plan releases: its site built and packed once, with no lane in scope.
 */
export const buildSites = Effect.fn('buildSites')(function* (root: string, targets: readonly TargetWorkspace[], plan: ReleasePlan) {
  return yield* Effect.forEach(
    plan.siteReleases,
    (release) => {
      return Effect.flatMap(siteWorkspace(root, targets, release.workspace), (site) => {
        return buildSite(site, release);
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The `Tag` and `GitHubRelease` steps of each Pages site the plan releases, its GitHub Release published in the same
 * run ({@link releaseSite}).
 */
export const releaseSites = Effect.fn('releaseSites')(function* (
  project: ReleasedProject & {
    readonly plan: ReleasePlan;
  },
  artifacts: readonly BuiltArtifact[],
) {
  const path = yield* Path.Path;

  yield* Effect.forEach(
    project.plan.siteReleases,
    (release) => {
      return Effect.flatMap(siteWorkspace(project.root, project.targets, release.workspace), ({ workspace }) => {
        const site: SiteFolder = {
          config: project.config,
          folder: path.join(project.root, workspace.folder),
        };

        return releaseSite(site, release, artifacts);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The newer version of its lane a planned version of files names, none where it is the newest or not planned.
 */
const newerThan = (plan: ReleasePlan, release: SiteRelease) => {
  const planned = Array.findFirst([...plan.fileReleases, ...plan.filePublications], ({ version, workspace }) => {
    return workspace === release.workspace && version === release.version;
  });

  return Option.match(planned, {
    onNone: Function.constant({}),
    onSome: Struct.pick(['newer']),
  });
};

/**
 * Publishes the GitHub Release of each Pages site the plan releases that has files released with it, once those are
 * attached ({@link publishWithSite}), so that the `pages` job finds it published. A site without files is published by
 * its own release ({@link releaseSites}).
 */
export const publishSitesWithFiles = Effect.fn('publishSitesWithFiles')(function* ({
  config,
  plan,
}: Pick<ReleasedProject, 'config'> & {
  readonly plan: ReleasePlan;
}) {
  yield* Effect.forEach(
    plan.siteReleases,
    (release) => {
      return Option.match(filesTargetOf(config, release.workspace), {
        onNone: Function.constant(Effect.void),
        onSome: (target) => {
          return publishWithSite(config, {
            ...Struct.omit(release, ['commit']),
            ...newerThan(plan, release),
            files: declaredFiles(target, release.version),
          });
        },
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Records each site deployment that awaits a sign-off ({@link awaitSiteSignOff}): the deploy job's, so that no `pages`
 * job enters the `github-pages` environment without deploying a site.
 */
export const awaitSiteSignOffs = Effect.fn('awaitSiteSignOffs')(function* (config: ReleaseConfig, siteDeploys: readonly SiteDeploy[]) {
  yield* Effect.forEach(
    Array.filter(siteDeploys, (candidate) => {
      return candidate.signOff;
    }),
    (deploy) => {
      return awaitSiteSignOff(config, deploy);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The site deployment a `pages` job deploys: the last of its scope that awaits no sign-off.
 */
const deployedSite = (siteDeploys: readonly SiteDeploy[]) => {
  return Array.last(
    Array.filter(siteDeploys, (candidate) => {
      return !candidate.signOff;
    }),
  );
};

/**
 * The first half of the `pages` job of a target × lane: observes and plans the Project afresh, and unpacks
 * the site build of the site deployment in its scope that awaits no sign-off into `out`
 * ({@link prepareSiteDeploy}), for the workflow to hand to GitHub Pages. Whether it unpacked one, which starts the
 * workflow's Pages steps; a target carries one lane on Pages, so a matrix entry deploys at most one site. A dry run
 * does nothing.
 */
export const siteJob = Effect.fn('siteJob')(function* ({ configFlag, event }: StageRun, scope: JobScope, out: string) {
  if (isDryRun(event)) {
    yield* dryRunNotice('pages');

    return false;
  }

  const { config, plan } = yield* observedProjectPlan(configFlag, event);
  const { siteDeploys } = scopedPlan(plan, scope);

  return yield* Option.match(deployedSite(siteDeploys), {
    onNone: () => {
      return Effect.succeed(false);
    },
    onSome: (deploy) => {
      return Effect.as(prepareSiteDeploy(config, deploy, out), true);
    },
  });
});

/**
 * The end of the `pages` job: observes and plans the Project afresh, and closes the Deployment of the site deployment
 * in its scope with `close`; nothing in a dry run or where the scope deploys no site.
 */
const closeSiteDeploy = Effect.fn('closeSiteDeploy')(function* ({ configFlag, event }: StageRun, scope: JobScope, close: typeof finishSiteDeploy) {
  if (isDryRun(event)) {
    return;
  }

  const { config, plan } = yield* observedProjectPlan(configFlag, event);

  yield* Effect.forEach(
    Option.toArray(deployedSite(scopedPlan(plan, scope).siteDeploys)),
    (deploy) => {
      return close(config, deploy);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The second half of the `pages` job, once `actions/deploy-pages` deployed the site: marks the Deployment of the site
 * deployment in its scope successful ({@link finishSiteDeploy}).
 */
export const siteDeployedJob = Effect.fn('siteDeployedJob')(function* (run: StageRun, scope: JobScope) {
  yield* closeSiteDeploy(run, scope, finishSiteDeploy);
});

/**
 * The second half of the `pages` job where its GitHub Pages steps failed: marks the Deployment of the site deployment
 * in its scope failed ({@link failSiteDeploy}), so that the next run deploys the site again.
 */
export const siteFailedJob = Effect.fn('siteFailedJob')(function* (run: StageRun, scope: JobScope) {
  yield* closeSiteDeploy(run, scope, failSiteDeploy);
});
