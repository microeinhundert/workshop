import { Array, Function } from 'effect';

import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * A titled section of the summary listing the given lines, none where there are none.
 */
const section = (title: string, lines: readonly string[]) => {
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
 * A version awaiting approval as a summary lists it, with the commands that approve and reject it under the Project's
 * configuration file.
 */
export const awaitingLine = (configFile: string, waiting: LaneRelease) => {
  const reference = `${waiting.workspace}@${waiting.version}`;

  return item(`${waiting.workspace} ${waiting.version} (${waiting.tag}): approve with \`npx release-kit approve --config ${configFile} ${reference}\`, or reject with \`npx release-kit reject --config ${configFile} ${reference}\`.`);
};

/**
 * A release plan as the job summary shows it, in Markdown, the commands of each version awaiting approval naming the
 * Project's configuration file.
 */
export const planSummary = (configFile: string, plan: ReleasePlan) => {
  const body = Array.match(plan.releases, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (releases) => {
      return Array.join(Array.map(releases, releaseItem), '\n');
    },
  });

  const awaiting = Array.map(plan.awaitingApproval, (waiting) => {
    return awaitingLine(configFile, waiting);
  });

  return `## Release plan of ${plan.project}\n\n${body}\n${section('Awaiting approval', awaiting)}${section('Notices', Array.map(plan.notices, item))}`;
};
