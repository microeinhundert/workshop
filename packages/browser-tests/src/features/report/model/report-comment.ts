import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Option, pipe, String } from 'effect';

import type { CaseResult, CasesManifest, Manifest, NotTested, Verdict } from '#src/features/results/model/manifest.ts';

/**
 * The hidden first line of the report comment, by which a later run finds the comment to update.
 */
export const REPORT_MARKER = '<!-- browser-tests-report -->';

/**
 * Where a reader finds what a run left behind: the workflow artifact
 * with the traces, and whether the pull request shows the screenshots.
 */
interface ReportPlaces {
  readonly artifactUrl: Option.Option<string>;
  readonly hasScreenshots: boolean;
}

/**
 * How each verdict reads in the report.
 */
const VERDICT_LABELS = LookupTable.make<Verdict, string>({
  failed: '❌ failed',
  inconclusive: '⚠️ inconclusive',
  passed: '✅ passed',
});

/**
 * Where a reviewer opens a Playwright trace.
 */
const TRACE_VIEWER = 'https://trace.playwright.dev';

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
    return `| ${cell(result.userStory)} | ${VERDICT_LABELS.get(result.verdict)} |`;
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
      return `**Verdict:** ${VERDICT_LABELS.get(result.verdict)}`;
    },
    onSome: (explanation) => {
      return `**Verdict:** ${VERDICT_LABELS.get(result.verdict)}\n\n${explanation}`;
    },
  });
};

/**
 * The line that names the trace of a case: in the run's workflow artifact at `artifactUrl` where one is given,
 * otherwise in the results folder. Either way it opens in Playwright's trace viewer.
 */
const traceParagraph = (result: CaseResult, artifactUrl: Option.Option<string>) => {
  return Option.map(result.trace, (trace) => {
    const where = Option.match(artifactUrl, {
      onNone: Function.constant('the results folder'),
      onSome: (url) => {
        return `the [workflow artifact](${url})`;
      },
    });

    return `**Trace:** \`${trace}\` in ${where}; open it in the [trace viewer](${TRACE_VIEWER}).`;
  });
};

/**
 * The line that says where the screenshot of a case is, none where the pull request does not show it.
 */
const screenshotParagraph = ({ screenshot }: CaseResult, hasScreenshots: boolean) => {
  if (Option.isNone(screenshot) || !hasScreenshots) {
    return Option.none();
  }

  return Option.some('**Screenshot:** in the "Artifacts" tab of this pull request.');
};

/**
 * The collapsible section of one case: its user story and verdict as the summary,
 * then the path it started on, the steps, the verdict with its explanation, the
 * screenshot and the trace. A failed case is expanded; every other case is collapsed.
 */
const caseSection = (result: CaseResult, { artifactUrl, hasScreenshots }: ReportPlaces) => {
  const opening = VERDICT_OPENINGS.get(result.verdict);

  const paragraphs = [`**Starts on:** \`${result.startPath}\``, `**Steps**\n\n${stepList(result)}`, verdictLine(result), ...Array.getSomes([screenshotParagraph(result, hasScreenshots), traceParagraph(result, artifactUrl)])];

  return Array.join([`${opening}\n<summary>${VERDICT_LABELS.get(result.verdict)} · ${result.userStory}</summary>`, ...paragraphs, '</details>'], '\n\n');
};

/**
 * The report of a run that tested something: a summary table of all cases, then one collapsible section per case.
 */
const casesReport = (run: CasesManifest, places: ReportPlaces) => {
  const sections = Array.map(run.cases, (result) => {
    return caseSection(result, places);
  });

  return `${Array.join([`${REPORT_MARKER}\n## Browser tests`, summaryTable(run.cases, run.notTested), ...sections], '\n\n')}\n`;
};

/**
 * The report of a run as the body of a pull request comment: a summary table of all cases,
 * then one collapsible section per case, which says where its screenshot and its trace are;
 * for a run with nothing to test, one line that says so. The body starts with `REPORT_MARKER`.
 */
export const reportComment = (manifest: Manifest, places: ReportPlaces) => {
  return Match.value(manifest).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: (run) => {
        return casesReport(run, places);
      },
      'nothing-to-test': ({ reason }) => {
        return `${REPORT_MARKER}\n**Browser tests:** nothing to test. ${reason}\n`;
      },
    }),
  );
};
