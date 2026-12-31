import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { missingAt, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { readAutomationReport } from '#src/features/automation-tests/api/automation-report.ts';
import { AutomationReportUnreadable } from '#src/features/automation-tests/model/automation-failures.ts';
import { AUTOMATION_REPORT_TEXT } from '#tests/helpers/written-files.ts';

layer(NodeServices.layer)('Automation report files', (it) => {
  it.effect('readAutomationReport reads the counts and tests of the report the engine wrote, byte-order mark included', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'index.json': AUTOMATION_REPORT_TEXT,
      });

      const report = yield* readAutomationReport(folder);

      assert.deepStrictEqual(report, {
        failed: 1,
        inProcess: 0,
        notRun: 0,
        succeeded: 1,
        succeededWithWarnings: 0,
        tests: [
          {
            entries: [],
            fullTestPath: 'Perihelion.StageSpace.Position.keeps the audience’s right at +Y',
            state: 'Success',
          },
          {
            entries: [
              {
                event: {
                  message: 'The stage stands upstage of the row A',
                  type: 'Info',
                },
                filename: '',
                lineNumber: -1,
              },
              {
                event: {
                  message: "Expected 'How far upstage' to be 4.000000, but it was 3.000000.",
                  type: 'Error',
                },
                filename: '',
                lineNumber: -1,
              },
              {
                event: {
                  message: "Expected 'It is upstage' to be true.\r\n",
                  type: 'Error',
                },
                filename: '/stage/Source/Perihelion/Private/Tests/StageSpaceSpec.cpp',
                lineNumber: 31,
              },
            ],
            fullTestPath: 'Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X',
            state: 'Fail',
          },
        ],
      });
    });
  });

  it.effect('readAutomationReport fails with AutomationReportUnreadable, naming the folder, where the engine wrote no report', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const failure = yield* Effect.flip(readAutomationReport(folder));

      deepStrictEqual(
        failure,
        AutomationReportUnreadable.make({
          message: `The Automation tests left no readable report in ${folder}: NotFound: FileSystem.readFile (${folder}/index.json)`,
        }),
      );
    });
  });

  it.effect('readAutomationReport fails with AutomationReportUnreadable where the report is not one', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'index.json': '{"succeeded":"all"}',
      });

      const failure = yield* Effect.flip(readAutomationReport(folder));

      deepStrictEqual(
        failure,
        AutomationReportUnreadable.make({
          message: `The Automation tests left no readable report in ${folder}: ${missingAt(['failed'])}`,
        }),
      );
    });
  });
});
