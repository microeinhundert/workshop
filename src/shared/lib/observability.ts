import { Cause, Effect, Exit, Metric } from 'effect';

import type { ImageGenerator } from '@/shared/model/ports';

/**
 * Counts tool calls by tool and outcome.
 */
const toolCalls = Metric.counter('studio_tool_calls', { description: 'Tool calls by tool and outcome', incremental: true });

/**
 * Times tool calls by tool.
 */
const toolDuration = Metric.timer('studio_tool_duration', { description: 'Tool call duration by tool' });

/**
 * Counts BFL provider calls by operation and outcome.
 */
const providerCalls = Metric.counter('studio_provider_calls', { description: 'BFL provider calls by operation and outcome', incremental: true });

/**
 * Times BFL provider calls by operation.
 */
const providerDuration = Metric.timer('studio_provider_call_duration', { description: 'BFL provider call duration by operation' });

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
 * Measures one call: its duration under the given attributes, and its outcome on the call counter.
 */
const measure = <Success, Failure, Requirements>(
  effect: Effect.Effect<Success, Failure, Requirements>,
  metrics: { readonly calls: typeof toolCalls; readonly duration: typeof toolDuration },
  attributes: Readonly<Record<string, string>>,
) => {
  return effect.pipe(
    Effect.trackDuration(Metric.withAttributes(metrics.duration, attributes)),
    Effect.onExit((exit) => {
      return Metric.update(Metric.withAttributes(metrics.calls, { ...attributes, outcome: outcomeOf(exit) }), 1);
    }),
  );
};

/**
 * Measures one tool call on the tool metrics.
 */
export const measureToolCall = <Success, Failure, Requirements>(tool: string, effect: Effect.Effect<Success, Failure, Requirements>) => {
  return measure(effect, { calls: toolCalls, duration: toolDuration }, { tool });
};

/**
 * Measures one provider call on the provider metrics.
 */
const measureProviderCall = <Success, Failure, Requirements>(operation: string, effect: Effect.Effect<Success, Failure, Requirements>) => {
  return measure(effect, { calls: providerCalls, duration: providerDuration }, { operation });
};

/**
 * The image provider with every call measured on the provider metrics.
 */
export const measuredGenerator = (generator: ImageGenerator): ImageGenerator => {
  return {
    download: (url) => {
      return measureProviderCall('download', generator.download(url));
    },
    poll: (url, key, timeout) => {
      return measureProviderCall('poll', generator.poll(url, key, timeout));
    },
    submit: (input, key) => {
      return measureProviderCall('submit', generator.submit(input, key));
    },
    verify: (key) => {
      return measureProviderCall('verify', generator.verify(key));
    },
  };
};
