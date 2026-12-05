import { Effect, Layer } from 'effect';

/**
 * Provides what a layer builds to an effect, below the composition root: builds the layer (`Layer.build`) in a scope that
 * lives as long as the effect and gives the effect the built services (`Effect.provideContext`), so the layer is released
 * when the effect ends. It is the form for a function, a test or a test helper that needs a layer's services, where
 * `Effect.provide(layer)` is refused outside an entry point (`effecttsgo/strict-effect-provide`, `house/no-bare-layer-provide`).
 * The services the layer does not provide stay in the effect's requirements, and a failure of the layer fails the effect.
 */
export const provideBuilt = <Provided, LayerFailure, LayerRequirements>(layer: Layer.Layer<Provided, LayerFailure, LayerRequirements>) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
    const context = yield* Layer.build(layer);

    return yield* Effect.provideContext(effect, context);
  }, Effect.scoped);
};
