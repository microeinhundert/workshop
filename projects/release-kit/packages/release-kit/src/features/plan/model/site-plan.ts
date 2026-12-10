import { Array, Function, Option, Order, Predicate, Record, Result, Schema } from 'effect';

import { LaneNameSchema, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { siteAssetName } from '#src/features/kinds/model/target-kind.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedSite, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { requireRequestedSiteDeploy } from '#src/features/plan/model/deploy-request.ts';
import { finishedIn, intendedVersion, type LaneOfTarget, rejectedIn } from '#src/features/plan/model/lane-history.ts';
import type { SiteDeploy } from '#src/features/plan/model/lane-moves.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { pagesTargetOf, releasesVersions, siteReleaseLanes } from '#src/features/plan/model/release-lanes.ts';
import { heldNotice } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * The release of a Pages target's manifest version a run makes: its site built from the run's commit, tagged, and
 * attached to a GitHub Release published in the same run (Pages has no platform approval to wait for), in its lane.
 */
export const SiteReleaseSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A site release.
 */
export type SiteRelease = typeof SiteReleaseSchema.Type;

/**
 * What a plan does about the Project's Pages targets: the releases it makes, the deployments it makes from release
 * assets (or awaits a sign-off of), and the notices a person should read.
 */
export interface SitePlan {
  readonly notices: readonly string[];
  readonly siteDeploys: readonly SiteDeploy[];
  readonly siteReleases: readonly SiteRelease[];
}

/**
 * The plan of no Pages work, with which every plan starts.
 */
export const NO_SITES: SitePlan = {
  notices: [],
  siteDeploys: [],
  siteReleases: [],
};

/**
 * Whether a published GitHub Release on a site's tag carries its site build, so that the release is finished.
 */
const releaseFinished = (site: ObservedSite) => {
  const asset = siteAssetName(site.workspace, site.version);

  return Array.some(site.releases, (release) => {
    if (release.draft) {
      return false;
    }

    return Array.some(release.assets, (candidate) => {
      return candidate.name === asset;
    });
  });
};

/**
 * The lane a site's version is released into: the one lane that may receive it first ({@link siteReleaseLanes}); a
 * notice where it is ambiguous, nothing where there is none.
 */
const requireSiteLane = (config: ReleaseConfig, site: ObservedSite): Result.Result<string, readonly string[]> => {
  const target = pagesTargetOf(config, site.workspace);

  if (Option.isNone(target)) {
    return Result.fail([]);
  }

  return Array.match(siteReleaseLanes(config, target.value, site.version), {
    onEmpty: () => {
      return Result.fail(Option.isSome(preTagOf(site.version)) ? [`${site.workspace} ${site.version} is a prerelease, but the target carries no \`release\` lane named after its pre tag, so it is not released.`] : []);
    },
    onNonEmpty: ([only, ...others]) => {
      if (Array.isReadonlyArrayEmpty(others)) {
        return Result.succeed(only);
      }

      return Result.fail([`${site.workspace} ${site.version} could go to several lanes (${Array.join([only, ...others], ', ')}), but a Pages target deploys one site: name one in the target's \`lanes\`.`]);
    },
  });
};

/**
 * The `from` of a deployment that replaces the lane's intended release, where it has one other than the version.
 */
const replacing = (intended: Option.Option<string>, version: string) => {
  return Option.match(
    Option.filter(intended, (candidate) => {
      return candidate !== version;
    }),
    {
      onNone: Function.constant({}),
      onSome: (from) => {
        return {
          from,
        };
      },
    },
  );
};

/**
 * The deployment of a site's manifest version into its lane: now, or awaiting a manual run's sign-off where the lane
 * has approval; replacing the lane's intended release where it has one.
 */
const deployOfRelease = (config: ReleaseConfig, site: ObservedSite, lane: string): SiteDeploy => {
  const intended = intendedVersion(site.deployments, {
    environment: laneEnvironment(config.name, lane),
    workspace: site.workspace,
  });

  return {
    ...replacing(intended, site.version),
    lane,
    prerelease: Option.isSome(preTagOf(site.version)),
    signOff: Record.get(config.lanes, lane).pipe(
      Option.exists((declared) => {
        return declared.approval;
      }),
    ),
    tag: site.tag.name,
    version: site.version,
    workspace: site.workspace,
  };
};

/**
 * The release of a site's manifest version from the run's commit, into the lane it is deployed to.
 */
const releaseOf = (state: ObservedState, site: ObservedSite, deploy: SiteDeploy): SiteRelease => {
  return {
    commit: state.commit,
    lane: deploy.lane,
    prerelease: deploy.prerelease,
    tag: site.tag.name,
    version: site.version,
    workspace: site.workspace,
  };
};

/**
 * The plan of a site's manifest version its lane does not take: rejected there (a notice), finished there, or older
 * than the version the lane serves since (a notice), which a rerun of a cut-off run of the older version would
 * otherwise deploy over it; none where the lane takes it. Only a manual run rolls a lane back.
 */
const notDeployed = (site: ObservedSite, history: LaneOfTarget, lane: string): Option.Option<SitePlan> => {
  if (rejectedIn(site.deployments, history, site.version)) {
    return Option.some({
      ...NO_SITES,
      notices: [`${site.workspace} ${site.version} was rejected for \`${lane}\`, so it is never deployed there.`],
    });
  }

  if (finishedIn(site.deployments, history, site.version)) {
    return Option.some(NO_SITES);
  }

  return Option.map(Option.filter(intendedVersion(site.deployments, history), Order.isGreaterThan(VersionOrder)(site.version)), (intended) => {
    return {
      ...NO_SITES,
      notices: [`${site.workspace} ${site.version} is older than ${intended}, which \`${lane}\` serves since, so it is not deployed there; a manual run with \`target\`, \`version\` and \`lane\` rolls the lane back.`],
    };
  });
};

/**
 * What the plan does about one Pages target's manifest version in its lane: nothing where the lane does not take it
 * ({@link notDeployed}); its release and deployment while the release is
 * unfinished (no tag, or no published GitHub Release with the site build); only the deployment where the release is
 * finished but the Deployment is not.
 */
const planSite = (config: ReleaseConfig, state: ObservedState) => {
  return (site: ObservedSite, lane: string): SitePlan => {
    const history: LaneOfTarget = {
      environment: laneEnvironment(config.name, lane),
      workspace: site.workspace,
    };

    const skipped = notDeployed(site, history, lane);

    if (Option.isSome(skipped)) {
      return skipped.value;
    }

    const deploy = deployOfRelease(config, site, lane);

    if (Option.isSome(site.tag.commit) && releaseFinished(site)) {
      return {
        ...NO_SITES,
        siteDeploys: [deploy],
      };
    }

    return {
      notices: [],
      siteDeploys: [deploy],
      siteReleases: [releaseOf(state, site, deploy)],
    };
  };
};

/**
 * What the plan does about one Pages target where the event releases versions: an untagged version whose workspace
 * the pending changesets bump waits for the release pull request that versions them, and a stable version of a Project
 * in a prerelease train for the train's end (a notice each); a version with no lane is left, any other is
 * {@link planSite}.
 */
const planReleasedSite = (config: ReleaseConfig, state: ObservedState) => {
  return (site: ObservedSite): SitePlan => {
    if (Option.isNone(site.tag.commit) && Array.contains(state.bumped, site.workspace)) {
      return {
        ...NO_SITES,
        notices: [heldNotice(`${site.workspace} ${site.version}`, site.workspace)],
      };
    }

    if (Predicate.isNotUndefined(config.prerelease) && Option.isNone(preTagOf(site.version))) {
      return {
        ...NO_SITES,
        notices: [`${site.workspace} ${site.version} is a stable version, but ${config.name} is in its \`${config.prerelease}\` prerelease train, which makes no stable release: it is released once the train ends.`],
      };
    }

    return Result.match(requireSiteLane(config, site), {
      onFailure: (notices) => {
        return {
          ...NO_SITES,
          notices,
        };
      },
      onSuccess: (lane) => {
        return planSite(config, state)(site, lane);
      },
    });
  };
};

/**
 * Two site plans as one.
 */
const combined = (one: SitePlan, other: SitePlan): SitePlan => {
  return {
    notices: Array.appendAll(one.notices, other.notices),
    siteDeploys: Array.appendAll(one.siteDeploys, other.siteDeploys),
    siteReleases: Array.appendAll(one.siteReleases, other.siteReleases),
  };
};

/**
 * A plan with a site plan's releases, deployments and notices added.
 */
export const withSites = <Plan extends SitePlan>(plan: Plan, sites: SitePlan): Plan => {
  const added = combined(plan, sites);

  return {
    ...plan,
    notices: added.notices,
    siteDeploys: added.siteDeploys,
    siteReleases: added.siteReleases,
  };
};

/**
 * What a run does about the Project's Pages targets, pure: an event that releases versions releases and deploys each
 * site's manifest version ({@link planReleasedSite}); a manual run's `deploy` of a Pages target deploys that version's
 * release asset ({@link requireRequestedSiteDeploy}, refused before planning where it is invalid).
 */
export const planSites = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): SitePlan => {
  const released = releasesVersions(config, event, state.defaultBranch) ? Array.reduce(Array.map(state.sites, planReleasedSite(config, state)), NO_SITES, combined) : NO_SITES;

  const requested = requireRequestedSiteDeploy(config, state, event).pipe(Result.getSuccess, Option.flatten);

  return combined(released, {
    ...NO_SITES,
    siteDeploys: Option.toArray(requested),
  });
};
