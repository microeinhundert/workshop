import { type Clock, type Console, type Context, Function, Layer, type Metric, Option } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { ChatImages } from '@/features/drafts/model/chat-images';
import type { PreviewRenderer } from '@/features/results/model/preview-renderer';

/**
 * Platform services and adapters a test may replace instead of the deployed defaults.
 */
export interface Overrides {
  readonly chatImages?: ChatImages | undefined;
  readonly clock?: Clock.Clock | undefined;
  readonly console?: Console.Console | undefined;
  readonly fetch?: typeof globalThis.fetch | undefined;
  readonly metricRegistry?: Metric.MetricRegistry | undefined;
  readonly previewRenderer?: PreviewRenderer | undefined;
  readonly random?: SecureRandom.SecureRandom['Service'] | undefined;
}

/**
 * Provides a service from its override when a test set one, and from the deployed layer otherwise.
 */
export const selectLayer = <Identifier, Service, Failure, Requirements>(key: Context.Key<Identifier, Service>, override: Service | undefined, deployed: Layer.Layer<Identifier, Failure, Requirements>) => {
  return Option.match(Option.fromUndefinedOr(override), {
    onNone: Function.constant(deployed),
    onSome: (service) => {
      return Layer.succeed(key, service);
    },
  });
};
