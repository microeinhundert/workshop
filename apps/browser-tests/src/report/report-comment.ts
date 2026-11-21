import { Array, HashMap, Option, pipe, String } from 'effect';

import type { VideoPlacement } from '#src/report/video-placement.ts';
import type { CaseResult, Manifest, NotTested, Verdict } from '#src/results/manifest.ts';

/**
 * The hidden first line of the report comment, by which a later run finds the comment to update.
 */
export const REPORT_MARKER = '<!-- browser-tests-report -->';

/**
 * How each verdict reads in the report.
 */
const VERDICT_LABELS = {
  failed: '❌ failed',
  inconclusive: '⚠️ inconclusive',
  passed: '✅ passed',
} satisfies Record<Verdict, string>;

/**
 * The placements of the recordings, by case id.
 */
export type VideoPlacements = HashMap.HashMap<string, VideoPlacement>;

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
    return `| ${cell(result.userStory)} | ${VERDICT_LABELS[result.verdict]} |`;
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
      return `**Verdict:** ${VERDICT_LABELS[result.verdict]}`;
    },
    onSome: (explanation) => {
      return `**Verdict:** ${VERDICT_LABELS[result.verdict]}\n\n${explanation}`;
    },
  });
};

/**
 * The recording of a case as its own paragraph. GitHub renders a player only for a video URL that stands alone in a
 * paragraph, so an inline recording is the bare URL; a recording that is not inline is a link to the run's artifact.
 */
const videoParagraph = (result: CaseResult, placement: Option.Option<VideoPlacement>) => {
  return Option.map(placement, (placed) => {
    if (placed.kind === 'inline') {
      return placed.url;
    }

    return `Recording: \`${Option.getOrElse(result.video, () => {
      return `${result.id}.mp4`;
    })}\` in the [workflow artifact](${placed.url}).`;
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
  const opening = result.verdict === 'failed' ? '<details open>' : '<details>';

  const paragraphs = [`**Seeded state:** ${result.seededState}`, ...Option.toArray(oneOffNote(result)), `**Steps**\n\n${stepList(result)}`, verdictLine(result), ...Option.toArray(videoParagraph(result, placement))];

  return Array.join([`${opening}\n<summary>${VERDICT_LABELS[result.verdict]} · ${result.userStory}</summary>`, ...paragraphs, '</details>'], '\n\n');
};

/**
 * The report of a run as the body of a pull request comment: a summary table of all cases, then one collapsible
 * section per case; for a run with nothing to test, one line that says so. The body starts with `REPORT_MARKER`.
 */
export const reportComment = (manifest: Manifest, placements: VideoPlacements) => {
  if (manifest.kind === 'nothing-to-test') {
    return `${REPORT_MARKER}\n**Browser tests:** nothing to test. ${manifest.reason}\n`;
  }

  const sections = Array.map(manifest.cases, (result) => {
    return caseSection(result, HashMap.get(placements, result.id));
  });

  return `${Array.join([`${REPORT_MARKER}\n## Browser tests`, summaryTable(manifest.cases, manifest.notTested), ...sections], '\n\n')}\n`;
};
