import type { Metric } from 'effect';

/**
 * An empty metric registry for one test application. Effect defines `Metric.MetricRegistry` as a native `Map`, so
 * this is the one place a test constructs one (exempt from `eslint/no-restricted-globals` in the lint config).
 */
export const freshMetricRegistry = (): Metric.MetricRegistry => {
  return new Map();
};
