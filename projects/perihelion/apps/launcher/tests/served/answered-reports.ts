import { Effect, Function, Layer, SubscriptionRef } from 'effect';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * Reports that ask the person and hold the answer for as long as the Launcher runs, and send nothing.
 */
export const answeredReportsLayer = Layer.effect(
  Reports,
  Effect.map(SubscriptionRef.make<ReportsState>('unasked'), (state) => {
    return Reports.of({
      changes: SubscriptionRef.changes(state),
      choose: (areSent) => {
        return SubscriptionRef.set(state, areSent ? 'agreed' : 'declined');
      },
      reportCause: Function.constant(Effect.void),
      reportPageFault: Function.constant(Effect.void),
      stageVariables: Function.constant(Effect.succeed({})),
    });
  }),
);
