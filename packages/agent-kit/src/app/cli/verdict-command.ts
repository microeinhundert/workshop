import { Array, Console, Effect } from 'effect';

import { verdictReport } from '#src/shared/lib/verdict-report.ts';
import { GateRefused } from '#src/shared/model/gate-failures.ts';

/**
 * Prints the report of a command's reasons on standard output and ends the command with a refusal (exit code 1) where
 * there are any.
 */
export const answerWith = Effect.fn('answerWith')(function* (command: string, reasons: readonly string[]) {
  const report = verdictReport(command, reasons);

  yield* Console.log(report);

  if (Array.isReadonlyArrayNonEmpty(reasons)) {
    return yield* GateRefused.make({
      message: report,
    });
  }
});
