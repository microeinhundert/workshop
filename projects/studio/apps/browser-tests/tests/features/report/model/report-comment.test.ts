import { assert, describe, it } from '@effect/vitest';
import { Array, Function, HashMap, Option, pipe, String, Tuple } from 'effect';

import { REPORT_MARKER, reportComment, type VideoPlacements } from '#src/features/report/model/report-comment.ts';
import type { CaseResult, Manifest } from '#src/features/results/model/manifest.ts';

/**
 * A case of a manifest with the given id and verdict.
 */
const result = (id: string, verdict: CaseResult['verdict'], explanation: Option.Option<string> = Option.none()): CaseResult => {
  return {
    explanation,
    id,
    screenshot: Option.none(),
    seededState: `State of ${id}.`,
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
    userStory: `Story of ${id}`,
    usesOneOffBuilder: false,
    verdict,
    video: Option.some(`${id}.mp4`),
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
 * No recording is placed anywhere.
 */
const NO_VIDEOS: VideoPlacements = HashMap.empty();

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
    const body = reportComment(manifest(result('one', 'passed')), NO_VIDEOS);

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
      NO_VIDEOS,
    );

    assert.include(body, '| Case | Verdict |\n| --- | --- |\n| Story of one | ✅ passed |\n| Story of two | ❌ failed |\n| Story of three | not tested: Over the limit of cases for one run. |');
  });

  it('expands a failed case and collapses the others', () => {
    const body = reportComment(manifest(result('one', 'passed'), result('two', 'failed'), result('three', 'inconclusive')), NO_VIDEOS);

    assert.include(sectionOf(body, 'Story of one'), '<details>\n<summary>✅ passed');
    assert.include(sectionOf(body, 'Story of two'), '<details open>\n<summary>❌ failed');
    assert.include(sectionOf(body, 'Story of three'), '<details>\n<summary>⚠️ inconclusive');
  });

  it('gives each case its seeded state, its numbered steps and its verdict with the explanation', () => {
    const body = reportComment(manifest(result('two', 'failed', Option.some('The library is empty although an image exists.'))), NO_VIDEOS);

    assert.include(
      sectionOf(body, 'Story of two'),
      '**Seeded state:** State of two.\n\n**Steps**\n\n1. Open the library. → It shows one image.\n2. Open the image. → The viewer shows the image.\n\n**Verdict:** ❌ failed\n\nThe library is empty although an image exists.',
    );
  });

  it('puts the URL of an inline recording alone in its own paragraph', () => {
    const placements: VideoPlacements = HashMap.make(
      Tuple.make('one', {
        kind: 'inline',
        url: 'https://github.com/user-attachments/assets/abc',
      }),
    );

    const body = reportComment(manifest(result('one', 'passed')), placements);

    assert.include(body, '\n\nhttps://github.com/user-attachments/assets/abc\n\n</details>');
  });

  it('links a recording that is not inline to the workflow artifact, leaving the other cases as they are', () => {
    const placements: VideoPlacements = HashMap.make(
      Tuple.make('one', {
        kind: 'inline',
        url: 'https://github.com/user-attachments/assets/abc',
      }),
      Tuple.make('two', {
        kind: 'artifact',
        url: 'https://github.com/o/r/actions/runs/1/artifacts/2',
      }),
    );

    const body = reportComment(manifest(result('one', 'passed'), result('two', 'passed')), placements);

    assert.include(sectionOf(body, 'Story of two'), 'Recording: `two.mp4` in the [workflow artifact](https://github.com/o/r/actions/runs/1/artifacts/2).');
    assert.include(sectionOf(body, 'Story of one'), '\n\nhttps://github.com/user-attachments/assets/abc\n\n');
  });

  it('links a recording the manifest names no file for to the workflow artifact under the case’s own name', () => {
    const placements: VideoPlacements = HashMap.make(
      Tuple.make('one', {
        kind: 'artifact',
        url: 'https://github.com/o/r/actions/runs/1/artifacts/2',
      }),
    );

    const unnamed: CaseResult = {
      ...result('one', 'passed'),
      video: Option.none(),
    };

    const body = reportComment(manifest(unnamed), placements);

    assert.include(sectionOf(body, 'Story of one'), 'Recording: `one.mp4` in the [workflow artifact](https://github.com/o/r/actions/runs/1/artifacts/2).');
  });

  it('flags a case that used a one-off builder', () => {
    const body = reportComment(
      manifest(
        {
          ...result('one', 'passed'),
          usesOneOffBuilder: true,
        },
        result('two', 'passed'),
      ),
      NO_VIDEOS,
    );

    assert.include(sectionOf(body, 'Story of one'), '**Uses a one-off builder:**');
    assert.notInclude(sectionOf(body, 'Story of two'), 'one-off builder');
  });

  it('keeps a user story with a table separator or a line break in one table cell', () => {
    const body = reportComment(
      manifest({
        ...result('one', 'passed'),
        userStory: 'As a user | admin,\nI sign in',
      }),
      NO_VIDEOS,
    );

    assert.include(body, '| As a user &#124; admin, I sign in | ✅ passed |');
  });

  it('is one line when there is nothing to test', () => {
    const body = reportComment(
      {
        kind: 'nothing-to-test',
        reason: 'A pure refactor.',
      },
      NO_VIDEOS,
    );

    assert.strictEqual(body, `${REPORT_MARKER}\n**Browser tests:** nothing to test. A pure refactor.\n`);
  });
});
