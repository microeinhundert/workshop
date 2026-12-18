import { Array, Function, Option } from 'effect';

import type { LaneDeploy, SiteDeploy } from '#src/features/plan/model/lane-moves.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { SiteRelease } from '#src/features/plan/model/site-plan.ts';

/**
 * A titled section of a summary listing the given lines, none where there are none.
 */
export const section = (title: string, lines: readonly string[]) => {
  return Array.match(lines, {
    onEmpty: Function.constant(''),
    onNonEmpty: (items) => {
      return `\n### ${title}\n\n${Array.join(items, '\n')}\n`;
    },
  });
};

/**
 * Prefixes a line as a Markdown list item.
 */
const item = (line: string) => {
  return `- ${line}`;
};

/**
 * A planned release as the summary lists it.
 */
const releaseItem = (release: PlannedRelease) => {
  return item(`${release.workspace} ${release.version} (${release.kind}) into ${release.lane} under \`${release.distTag}\``);
};

/**
 * A Pages site release as the summary lists it.
 */
const siteReleaseItem = (release: SiteRelease) => {
  return item(`${release.workspace} ${release.version} (pages) into ${release.lane}, tagged ${release.tag}`);
};

/**
 * A site deployment the run makes now as the summary lists it, with the lane's intended release it replaces.
 */
const siteDeployItem = (deploy: SiteDeploy) => {
  const replacing = Option.match(Option.fromUndefinedOr(deploy.from), {
    onNone: Function.constant(''),
    onSome: (from) => {
      return `, replacing ${from}`;
    },
  });

  return item(`${deploy.workspace} ${deploy.version} to ${deploy.lane} from ${deploy.tag}${replacing}`);
};

/**
 * A deployment awaiting a manual run's sign-off as a summary lists it, naming the run's inputs.
 */
export const signOffLine = (deploy: Pick<LaneDeploy, 'lane' | 'version' | 'workspace'>) => {
  return item(`${deploy.workspace} ${deploy.version} to ${deploy.lane}: sign off with a manual run of the release workflow with \`target\` ${deploy.workspace}, \`version\` ${deploy.version} and \`lane\` ${deploy.lane}.`);
};

/**
 * A version awaiting approval as a summary lists it, with the commands that approve and reject it under the Project's
 * configuration file.
 */
export const awaitingLine = (configFile: string, waiting: LaneRelease) => {
  const reference = `${waiting.workspace}@${waiting.version}`;

  return item(`${waiting.workspace} ${waiting.version} (${waiting.tag}): approve with \`npx release-kit approve --config ${configFile} ${reference}\`, or reject with \`npx release-kit reject --config ${configFile} ${reference}\`.`);
};

/**
 * A release plan as the job summary shows it, in Markdown: its npm and Pages releases, the site deployments it makes,
 * then what awaits approval (the commands of each version naming the Project's configuration file, and the manual run
 * each site deployment awaiting a sign-off needs) and the notices.
 */
export const planSummary = (configFile: string, plan: ReleasePlan) => {
  const releases = Array.appendAll(Array.map(plan.releases, releaseItem), Array.map(plan.siteReleases, siteReleaseItem));

  const body = Array.match(releases, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (items) => {
      return Array.join(items, '\n');
    },
  });

  const signOffs = Array.filter(plan.siteDeploys, (deploy) => {
    return deploy.signOff;
  });

  const deploys = Array.filter(plan.siteDeploys, (deploy) => {
    return !deploy.signOff;
  });

  const awaiting = Array.map(plan.awaitingApproval, (waiting) => {
    return awaitingLine(configFile, waiting);
  });

  return `## Release plan of ${plan.project}\n\n${body}\n${section('Site deployments', Array.map(deploys, siteDeployItem))}${section('Awaiting approval', Array.appendAll(awaiting, Array.map(signOffs, signOffLine)))}${section('Notices', Array.map(plan.notices, item))}`;
};
