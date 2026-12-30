import { Effect } from 'effect';

import { AutomationReportUnreadable } from '#src/features/automation-tests/model/automation-failures.ts';
import { AutomationReport } from '#src/features/automation-tests/model/automation-report.ts';
import { engineOutputReader } from '#src/shared/api/engine-output.ts';

/**
 * Reads the report the Automation tests write as `index.json` into their report folder.
 */
const readReport = engineOutputReader('index.json', AutomationReport);

/**
 * The report the Automation tests wrote as `index.json` into a folder. Fails with `AutomationReportUnreadable`, naming
 * the folder and the cause, where there is none or it is not a report.
 */
export const readAutomationReport = Effect.fn('readAutomationReport')(
  function* (folder: string) {
    return yield* readReport(folder);
  },
  (effect, folder) => {
    return Effect.mapError(effect, (cause) => {
      return AutomationReportUnreadable.make({
        message: `The Automation tests left no readable report in ${folder}: ${cause.message}`,
      });
    });
  },
);
