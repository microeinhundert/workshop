import { Effect, Function, Layer, MutableRef, Stream, String, SubscriptionRef } from 'effect';

import { type ChoiceServices, chooseFor, keptStanding } from '#src/features/reports/lib/reports-choice.ts';
import { MOST_PAGE_FAULTS, type PageFault } from '#src/features/reports/model/page-fault.ts';
import { type EnvironmentVariables, ReportService } from '#src/features/reports/model/report-service.ts';
import { REPORTS_STANDING, stateOf } from '#src/features/reports/model/reports-standing.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * An error of the page in words: its stack, which begins with its name and its message, or these where it has none.
 */
const textOf = ({ message, name, stack }: PageFault) => {
  if (String.isEmpty(stack)) {
    return `${name}: ${message}`;
  }

  return stack;
};

/**
 * Logs the errors of the page and reports them, up to a number of them.
 */
const boundedFaults = Effect.gen(function* () {
  const { reportPageFault } = yield* ReportService;
  const taken = MutableRef.make(0);

  return (fault: PageFault) => {
    return Effect.logError('launcher_page_failed').pipe(
      Effect.annotateLogs('cause', textOf(fault)),
      Effect.andThen(reportPageFault(fault)),
      Effect.when(
        Effect.sync(() => {
          return MutableRef.getAndIncrement(taken) < MOST_PAGE_FAULTS;
        }),
      ),
      Effect.asVoid,
    );
  };
});

/**
 * The reports of a build that has somewhere to report to: on from the start where the person agreed before.
 */
const makeChosen = Effect.gen(function* () {
  const { reportCause, stageVariables, turnOn } = yield* ReportService;
  const opened = yield* keptStanding;
  const standing = yield* SubscriptionRef.make(opened);

  if (REPORTS_STANDING.$is('Agreed')(opened)) {
    yield* turnOn;
  }

  return Reports.of({
    changes: Stream.map(SubscriptionRef.changes(standing), stateOf),
    choose: yield* chooseFor(standing),
    reportCause,
    reportPageFault: yield* boundedFaults,
    stageVariables: Effect.fnUntraced(function* (version: string) {
      const current = yield* SubscriptionRef.get(standing);

      if (!REPORTS_STANDING.$is('Agreed')(current)) {
        return {};
      }

      return yield* stageVariables({
        consentId: current.consentId,
        version,
      });
    }),
  });
});

/**
 * The reports of a build that has nowhere to report to: there is nothing to ask, and nothing is ever turned on.
 */
const makeUnavailable = Effect.gen(function* () {
  const { reportCause } = yield* ReportService;

  return Reports.of({
    changes: Stream.succeed('unavailable'),
    choose: Function.constant(Effect.void),
    reportCause,
    reportPageFault: yield* boundedFaults,
    stageVariables: Function.constant(Effect.succeed<EnvironmentVariables>({})),
  });
});

/**
 * The reports of a build, whichever it is.
 */
const makeReports = Effect.gen(function* () {
  const { isAvailable } = yield* ReportService;

  if (!isAvailable) {
    return yield* makeUnavailable;
  }

  return yield* makeChosen;
});

/**
 * The reports of a Launcher, sent with the service. It keeps the only switch of the service to itself, so nothing is
 * collected or sent but by the choice of the person. Closing the scope sends what was collected.
 */
export const consentedReportsLayer = <Requirements>(serviceLayer: Layer.Layer<ReportService, never, Requirements>): Layer.Layer<Reports, never, ChoiceServices | Requirements> => {
  return Layer.provideMerge(Layer.effect(Reports, makeReports), serviceLayer);
};
