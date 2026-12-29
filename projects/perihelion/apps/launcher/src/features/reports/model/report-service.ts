import { type Cause, Context, type Effect } from 'effect';

import type { PageFault } from '#src/features/reports/model/page-fault.ts';
import type { ConsentId } from '#src/features/reports/model/reports-standing.ts';

/**
 * Environment variables by their names.
 */
export type EnvironmentVariables = { readonly [Name in string]: string };

/**
 * A Stage that may report: the yes it does so under, and its version.
 */
export interface ReportingStage {
  readonly consentId: ConsentId;
  readonly version: string;
}

/**
 * Collects and sends reports, from the moment it is turned on until it is turned off.
 */
interface ReportServicePort {
  /**
   * Whether the build has anywhere to report to.
   */
  readonly isAvailable: boolean;
  /**
   * Reports what went wrong with an effect.
   */
  readonly reportCause: (cause: Cause.Cause<unknown>) => Effect.Effect<void>;
  /**
   * Reports an error of the page.
   */
  readonly reportPageFault: (fault: PageFault) => Effect.Effect<void>;
  /**
   * What the Stage is started with so that it reports too, in the trace of the
   * span around the call. Nothing where the build has nowhere for it to report to.
   */
  readonly stageVariables: (stage: ReportingStage) => Effect.Effect<EnvironmentVariables>;
  /**
   * Collects nothing any more, throws away what was collected and stops what is on its way.
   */
  readonly turnOff: Effect.Effect<void>;
  /**
   * Collects and sends what happens from now on.
   */
  readonly turnOn: Effect.Effect<void>;
}

/**
 * What the reports are sent with. A layer of it is turned off as it is made, and
 * also installs what hears of the logs, the crashes and the traces of the program.
 */
export class ReportService extends Context.Service<ReportService, ReportServicePort>()('@microeinhundert/perihelion-launcher/features/reports/model/report-service/ReportService') {}
