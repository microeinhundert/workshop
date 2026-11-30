import { LookupTable } from '@studio/effect-kit';
import { Array, HashMap, Match, Option, pipe, String } from 'effect';

import type { VideoPlacement } from '#src/features/report/model/video-placement.ts';
import type { CaseResult, CasesManifest, Manifest, NotTested, Verdict } from '#src/features/results/model/manifest.ts';

/**
 * The hidden first line of the report comment, by which a later run finds the comment to update.
 */
export const REPORT_MARKER = '<!-- browser-tests-report -->';

/**
 * How each verdict reads in the report.
 */
const VERDICT_LABELS = LookupTable.make<Verdict, string>({
  failed: '❌ failed',
  inconclusive: '⚠️ inconclusive',
  passed: '✅ passed',
});

/**
 * The placements of the recordings, by case id.
 */
export type VideoPlacements = HashMap.HashMap<string, VideoPlacement>;

/**
 * The tag that opens the section of a case by its verdict: a failed case is expanded, every other case is collapsed.
 */
const VERDICT_OPENINGS = LookupTable.make<Verdict, string>({
  failed: '<details open>',
  inconclusive: '<details>',
  passed: '<details>',
});

/**
 * The cell separator of a Markdown table as a character reference, so a text can contain it.
 */
const ESCAPED_SEPARATOR = '&#124;';

/**
 * A text inside a table cell: one line, with the cell separator written as a character reference.
 */
const cell = (text: string) => {
  return pipe(text, String.replaceAll('\n', ' '), String.replaceAll('|', ESCAPED_SEPARATOR));
};

/**
 * The summary table: one row per case with its verdict, then one per planned case that did not run.
 */
const summaryTable = (cases: readonly CaseResult[], notTested: readonly NotTested[]) => {
  const ran = Array.map(cases, (result) => {
    return `| ${cell(result.userStory)} | ${LookupTable.get(VERDICT_LABELS, result.verdict)} |`;
  });

  const left = Array.map(notTested, (planned) => {
    return `| ${cell(planned.userStory)} | not tested: ${cell(planned.reason)} |`;
  });

  return Array.join(['| Case | Verdict |', '| --- | --- |', ...ran, ...left], '\n');
};

/**
 * The steps of a case as a numbered list: what the user does, then what the app is expected to show.
 */
const stepList = (result: CaseResult) => {
  return Array.join(
    Array.map(result.steps, (step, index) => {
      return `${index + 1}. ${step.action} → ${step.expected}`;
    }),
    '\n',
  );
};

/**
 * The verdict of a case with its explanation, when it has one.
 */
const verdictLine = (result: CaseResult) => {
  return Option.match(result.explanation, {
    onNone: () => {
      return `**Verdict:** ${LookupTable.get(VERDICT_LABELS, result.verdict)}`;
    },
    onSome: (explanation) => {
      return `**Verdict:** ${LookupTable.get(VERDICT_LABELS, result.verdict)}\n\n${explanation}`;
    },
  });
};

/**
 * The line that points to the recording of a case in the run's workflow artifact at the given URL.
 */
const artifactLink = (result: CaseResult, url: string) => {
  return `Recording: \`${Option.getOrElse(result.video, () => {
    return `${result.id}.mp4`;
  })}\` in the [workflow artifact](${url}).`;
};

/**
 * The recording of a case as its own paragraph. GitHub renders a player only for a video URL that stands alone in a
 * paragraph, so an inline recording is the bare URL; a recording that is not inline is a link to the run's artifact.
 */
const videoParagraph = (result: CaseResult, placement: Option.Option<VideoPlacement>) => {
  return Option.map(placement, (placed) => {
    return Match.value(placed).pipe(
      Match.discriminatorsExhaustive('kind')({
        artifact: ({ url }) => {
          return artifactLink(result, url);
        },
        inline: ({ url }) => {
          return url;
        },
      }),
    );
  });
};

/**
 * The note of a case whose spec seeded state of its own.
 */
const oneOffNote = (result: CaseResult) => {
  return Option.liftPredicate("**Uses a one-off builder:** the spec seeded part of this state itself, through the app's own tools.", () => {
    return result.usesOneOffBuilder;
  });
};

/**
 * The collapsible section of one case: its user story and verdict as the summary, then the seeded state, the steps,
 * the verdict with its explanation and the recording. A failed case is expanded; every other case is collapsed.
 */
const caseSection = (result: CaseResult, placement: Option.Option<VideoPlacement>) => {
  const opening = LookupTable.get(VERDICT_OPENINGS, result.verdict);

  const paragraphs = [`**Seeded state:** ${result.seededState}`, ...Option.toArray(oneOffNote(result)), `**Steps**\n\n${stepList(result)}`, verdictLine(result), ...Option.toArray(videoParagraph(result, placement))];

  return Array.join([`${opening}\n<summary>${LookupTable.get(VERDICT_LABELS, result.verdict)} · ${result.userStory}</summary>`, ...paragraphs, '</details>'], '\n\n');
};

/**
 * The report of a run that tested something: a summary table of all cases, then one collapsible section per case.
 */
const casesReport = (run: CasesManifest, placements: VideoPlacements) => {
  const sections = Array.map(run.cases, (result) => {
    return caseSection(result, HashMap.get(placements, result.id));
  });

  return `${Array.join([`${REPORT_MARKER}\n## Browser tests`, summaryTable(run.cases, run.notTested), ...sections], '\n\n')}\n`;
};

/**
 * The report of a run as the body of a pull request comment: a summary table of all cases, then one collapsible
 * section per case; for a run with nothing to test, one line that says so. The body starts with `REPORT_MARKER`.
 */
export const reportComment = (manifest: Manifest, placements: VideoPlacements) => {
  return Match.value(manifest).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: (run) => {
        return casesReport(run, placements);
      },
      'nothing-to-test': ({ reason }) => {
        return `${REPORT_MARKER}\n**Browser tests:** nothing to test. ${reason}\n`;
      },
    }),
  );
};
