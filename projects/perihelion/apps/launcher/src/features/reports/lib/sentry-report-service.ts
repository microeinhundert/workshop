import { captureCause, captureEvent, layerSwitch, type SentryOptions, SentrySwitch, stackFramesOf, traceHeaders } from '@microeinhundert/sentry';
import { Array, Effect, Function, Layer, Option, Redacted } from 'effect';
import type { HttpClient } from 'effect/http';

import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { textCleaner } from '#src/features/reports/lib/clean-text.ts';
import type { PageFault } from '#src/features/reports/model/page-fault.ts';
import { type EnvironmentVariables, ReportService } from '#src/features/reports/model/report-service.ts';
import type { SentryAddresses } from '#src/features/reports/model/sentry-addresses.ts';

/**
 * The share of traces that is sent: every one. Only what the person does begins a trace, a few times an hour, and a
 * smaller share would miss the one slow start somebody asks about.
 */
const TRACED_SHARE = 1;

/**
 * What the reports of a Launcher say of it, and where they go.
 */
interface SentryReportOptions {
  readonly addresses: SentryAddresses;
  /**
   * Whether this is the app people download or one a developer runs.
   */
  readonly environment: 'development' | 'production';
  /**
   * The version of the Launcher.
   */
  readonly version: string;
}

/**
 * The switch of a build without the Launcher's address: the Launcher itself then reports nothing.
 */
const switchlessLayer = Layer.succeed(
  SentrySwitch,
  SentrySwitch.of({
    turnOff: Effect.void,
    turnOn: Effect.void,
  }),
);

/**
 * Sends the Launcher's errors, logs and traces to the address while the switch is on, each text without whatever says
 * whose machine this is.
 */
const switchLayer = ({ addresses, environment, version }: SentryReportOptions) => {
  return Option.match(addresses.launcher, {
    onNone: Function.constant(switchlessLayer),
    onSome: (dsn) => {
      const options = Effect.map(thisMachine, (names): SentryOptions => {
        return {
          dsn,
          enableLogs: true,
          environment,
          release: `perihelion-launcher@${version}`,
          scrub: textCleaner(names),
          tracesSampleRate: TRACED_SHARE,
        };
      });

      // The address was read as one before, so nothing is left that could refuse it.
      return Layer.orDie(Layer.unwrap(Effect.map(options, layerSwitch)));
    },
  });
};

/**
 * The variables that carry a trace into the Stage.
 */
const traceVariables = Effect.map(traceHeaders, (headers): EnvironmentVariables => {
  return Option.match(headers, {
    onNone: Function.constant({}),
    onSome: ({ baggage, sentryTrace }) => {
      return {
        SENTRY_TRACE: sentryTrace,
        ...Option.match(baggage, {
          onNone: Function.constant({}),
          onSome: (text) => {
            return {
              SENTRY_BAGGAGE: text,
            };
          },
        }),
      };
    },
  });
});

/**
 * What a Stage reports to its own address with, nothing where the build has none for it.
 */
const stageVariablesOf = ({ addresses, environment }: SentryReportOptions) => {
  return Effect.fnUntraced(function* (version: string) {
    const trace = yield* traceVariables;

    return Option.match(addresses.stage, {
      onNone: Function.constant<EnvironmentVariables>({}),
      onSome: (dsn): EnvironmentVariables => {
        return {
          ...trace,
          SENTRY_DSN: Redacted.value(dsn),
          SENTRY_ENVIRONMENT: environment,
          SENTRY_RELEASE: `perihelion-stage@${version}`,
          SENTRY_TRACES_SAMPLE_RATE: `${TRACED_SHARE}`,
        };
      },
    });
  });
};

/**
 * Sends an error of the page with the frames of its stack.
 */
const capturePageFault = ({ message, name, stack }: PageFault) => {
  return captureEvent({
    exception: {
      values: [
        {
          mechanism: {
            handled: false,
            type: 'page',
          },
          stacktrace: {
            frames: stackFramesOf(stack),
          },
          type: name,
          value: message,
        },
      ],
    },
  }).pipe(Effect.asVoid);
};

/**
 * Reports the Launcher to Sentry, and the Stage where the build has an address for it.
 */
export const sentryReportServiceLayer = (options: SentryReportOptions): Layer.Layer<ReportService, never, HttpClient.HttpClient> => {
  const { launcher, stage } = options.addresses;

  const serviceLayer = Layer.effect(
    ReportService,
    Effect.map(SentrySwitch, ({ turnOff, turnOn }) => {
      return ReportService.of({
        isAvailable: Array.some([launcher, stage], Option.isSome),
        reportCause: (cause) => {
          return Effect.asVoid(captureCause(cause));
        },
        reportPageFault: capturePageFault,
        stageVariables: stageVariablesOf(options),
        turnOff,
        turnOn,
      });
    }),
  );

  return Layer.provideMerge(serviceLayer, switchLayer(options));
};
