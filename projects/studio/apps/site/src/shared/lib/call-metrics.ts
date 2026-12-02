import { Cause, Clock, Duration, Effect, Exit, Metric } from 'effect';

/**
 * Counts tool calls by tool and outcome.
 */
const toolCalls = Metric.counter('studio_tool_calls', {
  description: 'Tool calls by tool and outcome',
  incremental: true,
});

/**
 * Times tool calls by tool.
 */
const toolDuration = Metric.timer('studio_tool_duration', {
  description: 'Tool call duration by tool',
});

/**
 * Counts BFL provider calls by operation and outcome.
 */
const providerCalls = Metric.counter('studio_provider_calls', {
  description: 'BFL provider calls by operation and outcome',
  incremental: true,
});

/**
 * Times BFL provider calls by operation.
 */
const providerDuration = Metric.timer('studio_provider_call_duration', {
  description: 'BFL provider call duration by operation',
});

/**
 * The outcome label of a finished call: it succeeded, failed or was only interrupted.
 */
const outcomeOf = (exit: Exit.Exit<unknown, unknown>) => {
  if (Exit.isSuccess(exit)) {
    return 'success';
  }

  if (Cause.hasInterruptsOnly(exit.cause)) {
    return 'interrupted';
  }

  return 'failure';
};

/**
 * What one kind of call is measured on: its outcome counter, its duration timer and the log entry of a finished call.
 */
interface Measurement {
  readonly calls: typeof toolCalls;
  readonly duration: typeof toolDuration;
  readonly log: Effect.Effect<void>;
}

/**
 * A call that started at a millisecond reading of the clock, with the attributes that name it.
 */
interface StartedCall {
  readonly attributes: {
    readonly [key: string]: string;
  };
  readonly startedAt: number;
}

/**
 * Records a finished call: its outcome on the counter, its duration on the timer, and one log line carrying both.
 * The log line is how a measurement leaves the Worker: the metric registry lives only in the isolate, and the
 * hosting platform exposes the Worker's logs.
 */
const recordCall = Effect.fnUntraced(function* (measurement: Measurement, call: StartedCall, exit: Exit.Exit<unknown, unknown>) {
  const durationMs = (yield* Clock.currentTimeMillis) - call.startedAt;
  const outcome = outcomeOf(exit);

  yield* Metric.update(Metric.withAttributes(measurement.duration, call.attributes), Duration.millis(durationMs));
  yield* Metric.update(
    Metric.withAttributes(measurement.calls, {
      ...call.attributes,
      outcome,
    }),
    1,
  );
  yield* measurement.log.pipe(
    Effect.annotateLogs({
      ...call.attributes,
      durationMs,
      outcome,
    }),
  );
});

/**
 * Measures one call from its start to its exit, however it ends.
 */
const measure = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>, measurement: Measurement, attributes: { readonly [key: string]: string }) {
  const startedAt = yield* Clock.currentTimeMillis;

  return yield* Effect.onExit(effect, (exit) => {
    return recordCall(
      measurement,
      {
        attributes,
        startedAt,
      },
      exit,
    );
  });
});

/**
 * Measures one tool call on the tool metrics and logs it as `studio_tool_call`.
 */
export const measureToolCall = <Success, Failure, Requirements>(tool: string, effect: Effect.Effect<Success, Failure, Requirements>) => {
  return measure(
    effect,
    {
      calls: toolCalls,
      duration: toolDuration,
      log: Effect.logInfo('studio_tool_call'),
    },
    {
      tool,
    },
  );
};

/**
 * Measures one provider call on the provider metrics and logs it as `studio_provider_call`.
 */
export const measureProviderCall = <Success, Failure, Requirements>(operation: string, effect: Effect.Effect<Success, Failure, Requirements>) => {
  return measure(
    effect,
    {
      calls: providerCalls,
      duration: providerDuration,
      log: Effect.logInfo('studio_provider_call'),
    },
    {
      operation,
    },
  );
};
