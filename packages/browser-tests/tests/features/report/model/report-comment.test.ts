import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, String } from 'effect';

import { REPORT_MARKER, reportComment } from '#src/features/report/model/report-comment.ts';
import type { CaseResult, Manifest } from '#src/features/results/model/manifest.ts';

/**
 * A case of a manifest with the given id and verdict.
 */
const result = (id: string, verdict: CaseResult['verdict'], explanation: Option.Option<string> = Option.none()): CaseResult => {
  return {
    explanation,
    id,
    screenshot: Option.none(),
    startPath: `/${id}`,
    steps: [
      {
        action: 'Open the library.',
        expected: 'It shows one image.',
      },
      {
        action: 'Open the image.',
        expected: 'The viewer shows the image.',
      },
    ],
    trace: Option.some(`${id}.zip`),
    userStory: `Story of ${id}`,
    verdict,
  };
};

/**
 * A manifest with the given cases and no case left out.
 */
const manifest = (...cases: readonly CaseResult[]): Manifest => {
  return {
    cases,
    kind: 'cases',
    notTested: [],
  };
};

/**
 * A report rendered with no workflow artifact to link and no screenshots in the pull request.
 */
const NO_ARTIFACT = {
  artifactUrl: Option.none<string>(),
  hasScreenshots: false,
};

/**
 * The section of a case in a rendered report: from its opening tag to its closing tag.
 */
const sectionOf = (body: string, userStory: string) => {
  const section = Array.findFirst(String.split(body, '</details>'), (candidate) => {
    return pipe(candidate, String.includes(`· ${userStory}</summary>`));
  });

  return Option.getOrElse(section, Function.constant(''));
};

describe('Report comment', () => {
  it('starts with the marker a later run finds the comment by', () => {
    const body = reportComment(manifest(result('one', 'passed')), NO_ARTIFACT);

    assert.isTrue(pipe(body, String.startsWith(`${REPORT_MARKER}\n`)));
  });

  it('summarizes every case and every case left out in one table', () => {
    const body = reportComment(
      {
        cases: [result('one', 'passed'), result('two', 'failed')],
        kind: 'cases',
        notTested: [
          {
            reason: 'Over the limit of cases for one run.',
            userStory: 'Story of three',
          },
        ],
      },
      NO_ARTIFACT,
    );

    assert.include(body, '| Case | Verdict |\n| --- | --- |\n| Story of one | ✅ passed |\n| Story of two | ❌ failed |\n| Story of three | not tested: Over the limit of cases for one run. |');
  });

  it('expands a failed case and collapses the others', () => {
    const body = reportComment(manifest(result('one', 'passed'), result('two', 'failed'), result('three', 'inconclusive')), NO_ARTIFACT);

    assert.include(sectionOf(body, 'Story of one'), '<details>\n<summary>✅ passed');
    assert.include(sectionOf(body, 'Story of two'), '<details open>\n<summary>❌ failed');
    assert.include(sectionOf(body, 'Story of three'), '<details>\n<summary>⚠️ inconclusive');
  });

  it('gives each case its start path, its numbered steps and its verdict with the explanation', () => {
    const body = reportComment(manifest(result('two', 'failed', Option.some('The library is empty although an image exists.'))), NO_ARTIFACT);

    assert.include(
      sectionOf(body, 'Story of two'),
      '**Starts on:** `/two`\n\n**Steps**\n\n1. Open the library. → It shows one image.\n2. Open the image. → The viewer shows the image.\n\n**Verdict:** ❌ failed\n\nThe library is empty although an image exists.',
    );
  });

  it('names the trace of a case in the workflow artifact, with the trace viewer that opens it', () => {
    const body = reportComment(manifest(result('one', 'passed')), {
      ...NO_ARTIFACT,
      artifactUrl: Option.some('https://github.com/o/r/actions/runs/1/artifacts/2'),
    });

    assert.include(sectionOf(body, 'Story of one'), '**Trace:** `one.zip` in the [workflow artifact](https://github.com/o/r/actions/runs/1/artifacts/2); open it in the [trace viewer](https://trace.playwright.dev).');
  });

  it('names the trace in the results folder where no workflow artifact is given', () => {
    const body = reportComment(manifest(result('one', 'passed')), NO_ARTIFACT);

    assert.include(sectionOf(body, 'Story of one'), '**Trace:** `one.zip` in the results folder;');
  });

  it('names no trace for a case the browser kept none of', () => {
    const untraced: CaseResult = {
      ...result('one', 'inconclusive'),
      trace: Option.none(),
    };

    const body = reportComment(manifest(untraced), NO_ARTIFACT);

    assert.notInclude(sectionOf(body, 'Story of one'), '**Trace:**');
  });

  it('says where the screenshot of a case is only where the pull request shows it', () => {
    const run = manifest(
      {
        ...result('one', 'failed'),
        screenshot: Option.some('one.png'),
      },
      result('two', 'passed'),
    );

    const shown = reportComment(run, {
      ...NO_ARTIFACT,
      hasScreenshots: true,
    });

    assert.include(sectionOf(shown, 'Story of one'), '**Screenshot:** in the "Artifacts" tab of this pull request.');
    assert.notInclude(sectionOf(shown, 'Story of two'), '**Screenshot:**');
    assert.notInclude(reportComment(run, NO_ARTIFACT), '**Screenshot:**');
  });

  it('keeps a user story with a table separator or a line break in one table cell', () => {
    const body = reportComment(
      manifest({
        ...result('one', 'passed'),
        userStory: 'As a user | admin,\nI sign in',
      }),
      NO_ARTIFACT,
    );

    assert.include(body, '| As a user &#124; admin, I sign in | ✅ passed |');
  });

  it('is one line when there is nothing to test', () => {
    const body = reportComment(
      {
        kind: 'nothing-to-test',
        reason: 'A pure refactor.',
      },
      NO_ARTIFACT,
    );

    assert.strictEqual(body, `${REPORT_MARKER}\n**Browser tests:** nothing to test. A pure refactor.\n`);
  });
});
