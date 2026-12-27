import { Boolean, Context, Effect, FileSystem, Function, Layer, MutableRef, Option, Path, Semaphore, Stream, String, SubscriptionRef } from 'effect';

import { forgetChoice, readChoice, writeChoice } from '#src/features/reports/api/kept-choice.ts';
import { MOST_PAGE_FAULTS, type PageFault } from '#src/features/reports/model/page-fault.ts';
import { type EnvironmentVariables, ReportService } from '#src/features/reports/model/report-service.ts';
import { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';
import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What the Launcher may do by the choice that was kept.
 */
const stateOf = (kept: Option.Option<boolean>): ReportsState => {
  return Option.match(kept, {
    onNone: Function.constant('unasked'),
    onSome: Boolean.match({
      onFalse: Function.constant('declined'),
      onTrue: Function.constant('agreed'),
    }),
  });
};

/**
 * What the choice is kept with.
 */
type ChoiceServices = FileSystem.FileSystem | LauncherFolder | Path.Path;

/**
 * Carries out a choice. A yes sends nothing before it is kept, since nobody would know of it at the next start; a no
 * holds before it is, and where it cannot be kept a yes from before is at least forgotten. Where neither can be done,
 * the state says so until a no is kept after all.
 */
const carryOut = Effect.fnUntraced(function* (state: SubscriptionRef.SubscriptionRef<ReportsState>, areSent: boolean) {
  const { turnOff, turnOn } = yield* ReportService;

  if (areSent) {
    yield* writeChoice(true);
    yield* turnOn;

    return yield* SubscriptionRef.set(state, 'agreed');
  }

  yield* SubscriptionRef.set(state, 'declined');
  yield* turnOff;
  yield* writeChoice(false).pipe(
    Effect.catch(Function.constant(forgetChoice)),
    Effect.tapError(() => {
      return SubscriptionRef.set(state, 'declinedUnkept');
    }),
  );
});

/**
 * Makes what carries out one choice after the other, each to its end.
 */
const chooseFor = Effect.fnUntraced(function* (state: SubscriptionRef.SubscriptionRef<ReportsState>) {
  const services = yield* Effect.map(Effect.context<ChoiceServices | ReportService>(), Context.pick(FileSystem.FileSystem, LauncherFolder, Path.Path, ReportService));
  const turns = yield* Semaphore.make(1);

  return (areSent: boolean) => {
    return carryOut(state, areSent).pipe(
      Effect.mapError((cause) => {
        return ChoiceNotKept.make({
          cause,
        });
      }),
      turns.withPermits(1),
      Effect.uninterruptible,
      Effect.provideContext(services),
    );
  };
});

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
  const kept = yield* readChoice;
  const state = yield* SubscriptionRef.make(stateOf(kept));

  if (Option.contains(kept, true)) {
    yield* turnOn;
  }

  return Reports.of({
    changes: SubscriptionRef.changes(state),
    choose: yield* chooseFor(state),
    reportCause,
    reportPageFault: yield* boundedFaults,
    stageVariables: Effect.fnUntraced(function* (version: string) {
      const current = yield* SubscriptionRef.get(state);

      if (current !== 'agreed') {
        return {};
      }

      return yield* stageVariables(version);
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
