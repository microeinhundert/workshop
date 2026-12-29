import { Array, Function, Option } from 'effect';

import type { FilePublication, FileRelease } from '#src/features/plan/model/files-plan.ts';
import type { LaneDeploy } from '#src/features/plan/model/npm-lane-moves.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { SiteDeploy } from '#src/features/plan/model/site-deploy.ts';
import type { SiteRelease } from '#src/features/plan/model/site-plan.ts';
import { waitingLine } from '#src/features/plan/model/waiting-text.ts';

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
 * A part of a release's line naming files, none where there are none.
 */
const namedFiles = (words: string, names: readonly string[]) => {
  return Array.match(names, {
    onEmpty: Function.constant(''),
    onNonEmpty: (files) => {
      return `, ${words} ${Array.join(files, ', ')}`;
    },
  });
};

/**
 * A release of a `files` target as the summary lists it, with the files its GitHub Release still lacks: those the run
 * attaches and those it then waits for, and npm where it has the version too and has not published it.
 */
const fileReleaseItem = (release: FileRelease) => {
  const onNpm = release.npmPublished === false ? ', published once npm has published the version' : '';

  return item(`${release.workspace} ${release.version} (files) into ${release.lane}, tagged ${release.tag}${namedFiles('attaching', release.files)}${namedFiles('then waiting for a person to attach', release.awaited)}${onNpm}`);
};

/**
 * The publication of a complete draft as the summary lists it.
 */
const filePublicationItem = (publication: FilePublication) => {
  return item(`${publication.workspace} ${publication.version} into ${publication.lane}, the draft GitHub Release on ${publication.tag}`);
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
 * A version awaiting approval as a summary lists it, with the commands
 * that approve and reject it under the Project's configuration file.
 */
export const awaitingLine = (configFile: string, waiting: LaneRelease) => {
  const reference = `${waiting.workspace}@${waiting.version}`;

  return item(`${waiting.workspace} ${waiting.version} (${waiting.tag}): approve with \`npx release-kit approve --config ${configFile} ${reference}\`, or reject with \`npx release-kit reject --config ${configFile} ${reference}\`.`);
};

/**
 * A release plan as the job summary shows it, in Markdown: its releases of every kind of target,
 * the complete drafts it publishes and the site deployments it makes, then what awaits approval
 * (the commands of each version naming the Project's configuration file, and the manual run each
 * site deployment awaiting a sign-off needs), what waits for a person's files, and the notices.
 */
export const planSummary = (configFile: string, plan: ReleasePlan) => {
  const releases = Array.flatten([Array.map(plan.releases, releaseItem), Array.map(plan.siteReleases, siteReleaseItem), Array.map(plan.fileReleases, fileReleaseItem)]);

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

  const waiting = Array.map(plan.waitingFiles, (version) => {
    return waitingLine(configFile, version);
  });

  const sections = [
    section('Complete drafts to publish', Array.map(plan.filePublications, filePublicationItem)),
    section('Site deployments', Array.map(deploys, siteDeployItem)),
    section('Awaiting approval', Array.appendAll(awaiting, Array.map(signOffs, signOffLine))),
    section('Waiting for files', waiting),
    section('Notices', Array.map(plan.notices, item)),
  ];

  return `## Release plan of ${plan.project}\n\n${body}\n${Array.join(sections, '')}`;
};
