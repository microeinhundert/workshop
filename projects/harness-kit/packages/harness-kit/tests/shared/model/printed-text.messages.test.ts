import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, Result } from 'effect';

import { ownPlace } from '#src/features/config/model/config-place.ts';
import { refusalNotes } from '#src/features/format/model/format-refusal.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { linterOf } from '#src/features/lint/model/configured-linter.ts';
import { lintAnswer } from '#src/features/lint/model/lint-answer.ts';
import { failedProblem } from '#src/features/lint/model/lint-problem.ts';
import { requirePackageManager } from '#src/features/package-manager/model/package-manager.ts';
import { driftMessage } from '#src/features/settings/lib/settings-sync.ts';
import { PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import type { CallEdits, EditedFiles } from '#src/features/shell-edits/model/edited-files.ts';
import { editedNote } from '#src/features/shell-edits/model/edited-note.ts';
import { owedStatusReason } from '#src/features/status-sync/model/status-sync.ts';
import { failedObjection, interruptedObjection, missingFileObjection } from '#src/features/stop-command/model/check-report.ts';
import { gapFixes } from '#src/features/tracker-fields/model/gap-fixes.ts';
import { issueReport } from '#src/features/tracker/model/issue-report.ts';
import { SprintIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { callFailureFields } from '#src/shared/model/protocol-failures.ts';
import { issueOf, pullRequestOf } from '#tests/helpers/hand-off-checks.ts';
import { assertNameShown, HOSTILE_FOLDER, HOSTILE_NAME } from '#tests/helpers/hostile-name.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

/**
 * A run of a stop command in the hostile folder.
 */
const RUN = {
  command: 'npm test',
  log: `${HOSTILE_FOLDER}/test.log`,
  logName: 'test.log',
  root: HOSTILE_FOLDER,
};

/**
 * What the kit says of the package manager of the hostile folder, whose `package.json` and lockfiles name the given.
 */
const managerRefusal = (field: Option.Option<string>, lockfiles: readonly string[]) => {
  const facts = {
    field,
    folder: HOSTILE_FOLDER,
    lockfiles,
  };

  return Option.match(Result.getFailure(requirePackageManager(Option.some(facts), Option.none())), {
    onNone: Function.constant(''),
    onSome: ({ fix, message }) => {
      return `${message} ${fix}`;
    },
  });
};

/**
 * An issue whose key, title, status and parent are the hostile name.
 */
const ISSUE = issueOf(HOSTILE_NAME, {
  parent: Option.some(HOSTILE_NAME),
  status: {
    category: 'in_progress',
    name: HOSTILE_NAME,
  },
  title: HOSTILE_NAME,
});

/**
 * The objection to a changed workspace of the hostile folder without its manifest.
 */
const MISSING_FILE = missingFileObjection(RUN, {
  file: 'package.json',
  hint: 'npm ci',
});

/**
 * A linter of the hostile folder.
 */
const LINTER = linterOf({
  glob: '**/*',
  run: ['tidy', '{files}'],
});

/**
 * What the linter objects to that ran on a file of the hostile name.
 */
const LINT_PROBLEM = failedProblem(
  {
    command: ['tidy', HOSTILE_NAME],
    limits: {
      maxLineChars: 80,
      maxLines: 5,
    },
    linter: LINTER,
  },
  {
    exitCode: 1,
    output: 'boom',
  },
);

/**
 * An edit of the hostile folder.
 */
const HOSTILE_EDIT: EditedFiles = {
  files: [HOSTILE_FOLDER],
  through: 'python',
};

/**
 * The note on the given edits, with the kit's own step.
 */
const noteOn = (edits: CallEdits) => {
  return Option.getOrElse(editedNote(edits, Option.none()), Function.constant(''));
};

describe('the messages of the kit that name a path, a branch or an issue', () => {
  it.each([
    {
      says: `${MISSING_FILE.reason} ${MISSING_FILE.fix}`,
      what: 'missingFileObjection',
    },
    {
      says: interruptedObjection(RUN, 130).fix,
      what: 'interruptedObjection',
    },
    {
      says: failedObjection(
        RUN,
        {
          exitCode: 1,
          output: 'boom',
        },
        {
          maxLineChars: 80,
          maxLines: 5,
        },
      ).fix,
      what: 'failedObjection',
    },
    {
      says: blockText(
        lintAnswer(
          {
            id: PolicyIdSchema.make('lint'),
            log: `${HOSTILE_FOLDER}/lint.log`,
            root: HOSTILE_FOLDER,
          },
          [
            {
              answer: 'blocks',
              linter: LINTER,
              problems: [LINT_PROBLEM],
            },
          ],
        ),
      ),
      what: 'lintAnswer',
    },
    {
      says: LINT_PROBLEM.report,
      what: 'failedProblem',
    },
    {
      says: noteOn({
        guessed: Option.none(),
        told: Option.some(HOSTILE_EDIT),
      }),
      what: 'editedNote of a file the line tells it wrote',
    },
    {
      says: noteOn({
        guessed: Option.some(HOSTILE_EDIT),
        told: Option.none(),
      }),
      what: 'editedNote of a file a program may have written',
    },
    ...Array.map(
      refusalNotes(
        Array.makeBy(4, () => {
          return {
            exitCode: 1,
            file: HOSTILE_NAME,
            output: '',
            program: 'tidy',
          };
        }),
      ),
      (says, index) => {
        return {
          says,
          what: `note ${index + 1} of refusalNotes`,
        };
      },
    ),
    {
      says: managerRefusal(Option.some(`${HOSTILE_NAME}@1`), []),
      what: 'the refusal of a package manager',
    },
    {
      says: managerRefusal(Option.none(), ['package-lock.json', 'pnpm-lock.yaml']),
      what: 'the refusal of several lockfiles',
    },
    {
      says: owedStatusReason({
        expected: {
          rank: 1,
          role: 'done',
          status: 'Done',
        },
        key: HOSTILE_NAME,
        pullRequest: {
          ...pullRequestOf(HOSTILE_NAME),
          base: HOSTILE_NAME,
        },
        stage: 'merged_into_default',
        status: ISSUE.status,
      }),
      what: 'owedStatusReason',
    },
    {
      says: driftMessage(
        {
          configFile: `${HOSTILE_FOLDER}/a`,
          configPlace: ownPlace(`${HOSTILE_FOLDER}/a`),
          file: `${HOSTILE_FOLDER}/b`,
          target: PROJECT_TARGET,
        },
        ['a rule'],
      ),
      what: 'driftMessage',
    },
    {
      says: driftMessage(
        {
          configFile: `${HOSTILE_FOLDER}/a`,
          configPlace: {
            path: `${HOSTILE_FOLDER}/c`,
            replaced: `${HOSTILE_FOLDER}/d`,
          },
          file: `${HOSTILE_FOLDER}/b`,
          target: {
            ...PROJECT_TARGET,
            config: Option.some('c'),
          },
        },
        ['a rule'],
      ),
      what: 'driftMessage of a proposed configuration',
    },
    {
      says: gapFixes([
        {
          activeSprint: Option.some({
            id: SprintIdSchema.make(7),
            name: HOSTILE_NAME,
            state: 'active',
          }),
          gaps: ['owner', 'sprint'],
          issue: ISSUE,
        },
      ]).text,
      what: 'gapFixes',
    },
    {
      says: issueReport(ISSUE, Option.none(), Option.none()),
      what: 'issueReport',
    },
  ])('$what shows it on one line, with nothing that turns the line', ({ says }) => {
    assertNameShown(says);
  });

  it('issueReport keeps the lines of a description and marks what it cannot show', () => {
    const report = issueReport(
      {
        ...ISSUE,
        descriptionMd: 'First\r\n\u001B[2Jsecond',
      },
      Option.none(),
      Option.none(),
    );

    assert.include(report, 'First\r\n\uFFFD[2Jsecond');
  });

  it('the failure of a call of the forge or the tracker marks what its text cannot show, and keeps its lines', () => {
    const { message } = callFailureFields('gh', 'pr_get', 'refused: a\r\n\tb\u001B[2J\u202E\rc');

    assert.strictEqual(message, 'gh pr_get: refused: a\r\n\tb\uFFFD[2J\uFFFD\uFFFDc');
  });
});
