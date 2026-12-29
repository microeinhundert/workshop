import { Cause, Effect } from 'effect';
import type { App, Details, Event, RenderProcessGoneDetails, WebContents } from 'electron';

import { ProcessGone } from '#src/app/lib/process-failures.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * What tells of faults no Effect sees: Electron, of the processes
 * beside the Launcher's own, and Node, of errors nobody caught.
 */
export interface FaultSources {
  readonly app: Pick<App, 'off' | 'on'>;
  readonly process: Pick<NodeJS.Process, 'off' | 'on'>;
}

/**
 * How a process ends that has done its work.
 */
const CLEAN_EXIT = 'clean-exit';

/**
 * Logs a process that has ended by itself, and reports it.
 */
const reportGone = Effect.fnUntraced(function* (kind: string, exitCode: number, reason: string) {
  if (reason === CLEAN_EXIT) {
    return;
  }

  const { reportCause } = yield* Reports;

  yield* Effect.logError('launcher_process_gone').pipe(
    Effect.annotateLogs({
      exitCode,
      kind,
      reason,
    }),
  );
  yield* reportCause(
    Cause.fail(
      ProcessGone.make({
        exitCode,
        message: `The process ${kind} ended: ${reason}.`,
      }),
    ),
  );
});

/**
 * Logs an error of the program that nobody caught, and reports it.
 */
const reportUncaught = Effect.fnUntraced(function* (cause: unknown) {
  const { reportCause } = yield* Reports;
  const crash = Cause.die(cause);

  yield* Effect.logError('launcher_error_uncaught').pipe(Effect.annotateLogs('cause', Cause.pretty(crash)));
  yield* reportCause(crash);
});

/**
 * Logs and reports, for the scope, what goes wrong outside every Effect: the end of a process beside the Launcher's
 * own, and an error or a rejection nobody caught. What Electron then does about it stays as it is.
 */
export const watchFaults = Effect.fn('watchFaults')(function* ({ app, process }: FaultSources) {
  const services = yield* Effect.context<Reports>();
  const run = Effect.runForkWith(services);

  /**
   * Tells of the end of the page's process.
   */
  const onPageGone = (_event: Event, _page: WebContents, { exitCode, reason }: RenderProcessGoneDetails) => {
    run(reportGone('page', exitCode, reason));
  };

  /**
   * Tells of the end of a helper's process.
   */
  const onHelperGone = (_event: Event, { exitCode, reason, type }: Details) => {
    run(reportGone(type, exitCode, reason));
  };

  /**
   * Tells of an error or of a rejection.
   */
  const onUncaught = (cause: unknown) => {
    run(reportUncaught(cause));
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on('render-process-gone', onPageGone);
      app.on('child-process-gone', onHelperGone);
      // Only looks on: with a listener of `uncaughtException`, Electron would no longer show its message.
      process.on('uncaughtExceptionMonitor', onUncaught);
      process.on('unhandledRejection', onUncaught);
    }),
    () => {
      return Effect.sync(() => {
        app.off('render-process-gone', onPageGone);
        app.off('child-process-gone', onHelperGone);
        process.off('uncaughtExceptionMonitor', onUncaught);
        process.off('unhandledRejection', onUncaught);
      });
    },
  );
});
