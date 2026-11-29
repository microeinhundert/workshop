import { Effect, Metric } from 'effect';

/**
 * An empty metric registry for one test application. Effect defines `Metric.MetricRegistry` as a native `Map`, so
 * this is the one place a test constructs one (exempt from `eslint/no-restricted-globals` in the lint config).
 */
export const freshMetricRegistry = (): Metric.MetricRegistry => {
  return new Map();
};

/**
 * Runs a test case against its own empty metric registry. Without it a case counts in the registry of its process,
 * where other suites of the same Vitest worker count the same metrics.
 */
export const withFreshMetrics = <Value, Failure, Requirements>(testCase: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.suspend(() => {
    return Effect.provideService(testCase, Metric.MetricRegistry, freshMetricRegistry());
  });
};
