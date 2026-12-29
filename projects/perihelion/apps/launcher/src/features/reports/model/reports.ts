import { type Cause, Context, type Effect, type Stream } from 'effect';

import type { PageFault } from '#src/features/reports/model/page-fault.ts';
import type { EnvironmentVariables } from '#src/features/reports/model/report-service.ts';
import type { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';
import type { ReportsState } from '#src/features/reports/model/reports-state.ts';

/**
 * Asks the person whether the Launcher and the Stage may report what goes wrong, and keeps to the answer.
 */
interface ReportsPort {
  /**
   * What the person has chosen, now and from now on.
   */
  readonly changes: Stream.Stream<ReportsState>;
  /**
   * Keeps the person's choice, which holds at once: a yes sends what happens from then on, and a no throws away what
   * was collected and stops what is on its way. A no that cannot be kept holds until the Launcher is closed. After that
   * the person is asked again, or a yes from before holds where not even that could be forgotten (`declinedUnkept`).
   */
  readonly choose: (areSent: boolean) => Effect.Effect<void, ChoiceNotKept>;
  /**
   * Reports what went wrong with an effect, where the person agreed.
   */
  readonly reportCause: (cause: Cause.Cause<unknown>) => Effect.Effect<void>;
  /**
   * Logs and reports an error of the page, up to a number of them.
   */
  readonly reportPageFault: (fault: PageFault) => Effect.Effect<void>;
  /**
   * What a Stage of the version is started with so that it reports too,
   * in the trace of the span around the call. Nothing where it may not.
   */
  readonly stageVariables: (version: string) => Effect.Effect<EnvironmentVariables>;
}

/**
 * The reports of the Launcher and the Stage.
 */
export class Reports extends Context.Service<Reports, ReportsPort>()('@microeinhundert/perihelion-launcher/features/reports/model/reports') {}
