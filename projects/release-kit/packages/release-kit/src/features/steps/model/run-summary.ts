import { Array, Function, Match, Result } from 'effect';

import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { awaitingLine } from '#src/features/plan/model/plan-summary.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * What the release stage did for one planned release: the release and what its `Publish` step left on the registry.
 */
export interface ReleaseOutcome {
  readonly publish: PublishOutcome;
  readonly release: PlannedRelease;
}

/**
 * The line of a release approved on the registry, whose GitHub Release the run published.
 */
const approvedLine = (release: LaneRelease) => {
  return `- ${release.workspace} ${release.version}: approved on npm; its GitHub Release is published and its Deployment to ${release.lane} succeeded.`;
};

/**
 * One release's line of the run summary.
 */
const outcomeLine = ({ publish, release }: ReleaseOutcome) => {
  const label = `${release.workspace} ${release.version}`;

  return Match.value(publish).pipe(
    Match.when('published', () => {
      return approvedLine(release);
    }),
    Match.when('refused', () => {
      return `- ${label}: rejected, so it is never staged again.`;
    }),
    Match.when('staged', () => {
      return `- ${label}: staged on npm under \`${release.distTag}\`, tagged ${release.tag} with a draft GitHub Release; awaiting approval.`;
    }),
    Match.exhaustive,
  );
};

/**
 * The line of a rejected release whose leftover draft the run deleted.
 */
const sweptLine = (release: LaneRelease) => {
  return `- ${release.workspace} ${release.version}: rejected; the draft GitHub Release left on ${release.tag} is deleted, the tag kept.`;
};

/**
 * A titled section of the summary holding the given lines, none where there are none.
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
 * The run's job summary in Markdown: what the release stage did for each release, each approval it finished and each
 * rejected draft it deleted, then every version awaiting approval (those it staged and those the plan found waiting)
 * with the commands that approve and reject it under the Project's configuration file, then the plan's notices.
 */
export const runSummary = (configFile: string, plan: ReleasePlan, outcomes: readonly ReleaseOutcome[]) => {
  const lines = Array.flatten([Array.map(outcomes, outcomeLine), Array.map(plan.approved, approvedLine), Array.map(plan.rejected, sweptLine)]);

  const done = Array.match(lines, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (items) => {
      return Array.join(items, '\n');
    },
  });

  const staged = Array.filterMap(outcomes, ({ publish, release }) => {
    if (publish !== 'staged') {
      return Result.failVoid;
    }

    return Result.succeed(awaitingLine(configFile, release));
  });

  const waiting = Array.map(plan.awaitingApproval, (release) => {
    return awaitingLine(configFile, release);
  });

  const awaiting = section('Awaiting approval', Array.appendAll(staged, waiting));

  const notices = section(
    'Notices',
    Array.map(plan.notices, (line) => {
      return `- ${line}`;
    }),
  );

  return `## Release run of ${plan.project}\n\n${done}\n${awaiting}${notices}`;
};
