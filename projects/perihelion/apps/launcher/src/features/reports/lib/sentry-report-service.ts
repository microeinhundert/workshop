import { captureCause, captureEvent, layerSwitch, type SentryEvent, type SentryLog, type SentryOptions, SentrySwitch, stackFramesOf, traceHeaders } from '@microeinhundert/sentry';
import { Effect, Function, Layer, Option, Redacted, Struct } from 'effect';
import type { HttpClient } from 'effect/http';

import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { textCleaner } from '#src/features/reports/lib/clean-text.ts';
import type { PageFault } from '#src/features/reports/model/page-fault.ts';
import { type EnvironmentVariables, ReportService } from '#src/features/reports/model/report-service.ts';

/**
 * The share of traces that is sent: every one. Only what the person does begins a trace, a few times an hour, and a
 * smaller share would miss the one slow start somebody asks about.
 */
const TRACED_SHARE = 1;

/**
 * What a report says of the program it comes from, since the Stage reports to the same project in Sentry, as `stage`.
 */
const APP = 'launcher';

/**
 * An error or a trace that says it is the Launcher's.
 */
const ofLauncher = (event: SentryEvent) => {
  return Option.some<SentryEvent>({
    ...event,
    tags: Struct.assign(event.tags ?? {}, {
      app: APP,
    }),
  });
};

/**
 * A log that says it is the Launcher's: a log has attributes and no tags.
 */
const logOfLauncher = (log: SentryLog) => {
  return Option.some<SentryLog>({
    ...log,
    attributes: Struct.assign(log.attributes, {
      app: {
        type: 'string',
        value: APP,
      },
    }),
  });
};

/**
 * What the reports of a Launcher say of it, and where they go.
 */
interface SentryReportOptions {
  /**
   * The address in Sentry the Launcher and the Stage report to, none in a build that reports nothing.
   */
  readonly address: Option.Option<Redacted.Redacted>;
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
 * The switch of a build without an address, which reports nothing.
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
const switchLayer = ({ address, environment, version }: SentryReportOptions) => {
  return Option.match(address, {
    onNone: Function.constant(switchlessLayer),
    onSome: (dsn) => {
      const options = Effect.map(thisMachine, (names): SentryOptions => {
        return {
          beforeSend: ofLauncher,
          beforeSendLog: logOfLauncher,
          beforeSendTransaction: ofLauncher,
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
 * What a Stage reports with, nothing where the build has no address.
 */
const stageVariablesOf = ({ address, environment }: SentryReportOptions) => {
  return Effect.fnUntraced(function* (version: string) {
    const trace = yield* traceVariables;

    return Option.match(address, {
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
 * Reports the Launcher and the Stage to Sentry, where the build has an address.
 */
export const sentryReportServiceLayer = (options: SentryReportOptions): Layer.Layer<ReportService, never, HttpClient.HttpClient> => {
  const serviceLayer = Layer.effect(
    ReportService,
    Effect.map(SentrySwitch, ({ turnOff, turnOn }) => {
      return ReportService.of({
        isAvailable: Option.isSome(options.address),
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
