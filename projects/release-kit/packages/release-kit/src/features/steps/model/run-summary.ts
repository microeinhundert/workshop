import { Array, Function, Match, Result } from 'effect';

import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import type { AwaitingApproval, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * What the release stage did for one planned release: the release and what its `Publish` step left on the registry.
 */
export interface ReleaseOutcome {
  readonly publish: PublishOutcome;
  readonly release: PlannedRelease;
}

/**
 * One release's line of the run summary.
 */
const outcomeLine = ({ publish, release }: ReleaseOutcome) => {
  const label = `${release.workspace} ${release.version}`;

  return Match.value(publish).pipe(
    Match.when('published', () => {
      return `- ${label}: on npm under \`${release.distTag}\`, tagged ${release.tag} with a draft GitHub Release.`;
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
 * A version awaiting approval as the summary lists it.
 */
const waitingLine = (entry: AwaitingApproval) => {
  return `- ${entry.workspace} ${entry.version} (${entry.tag})`;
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
 * The run's job summary in Markdown: what the release stage did for each release, then every version awaiting
 * approval, those it staged and those the plan found waiting, then the plan's notices.
 */
export const runSummary = (plan: ReleasePlan, outcomes: readonly ReleaseOutcome[]) => {
  const done = Array.match(outcomes, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (lines) => {
      return Array.join(Array.map(lines, outcomeLine), '\n');
    },
  });

  const staged = Array.filterMap(outcomes, ({ publish, release }) => {
    if (publish !== 'staged') {
      return Result.failVoid;
    }

    return Result.succeed(waitingLine(release));
  });

  const waiting = Array.map(plan.awaitingApproval, waitingLine);
  const awaiting = section('Awaiting approval', Array.appendAll(staged, waiting));

  const notices = section(
    'Notices',
    Array.map(plan.notices, (line) => {
      return `- ${line}`;
    }),
  );

  return `## Release run of ${plan.project}\n\n${done}\n${awaiting}${notices}`;
};
