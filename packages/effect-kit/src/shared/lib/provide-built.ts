import { Effect, Layer } from 'effect';

/**
 * Provides what a layer builds to an effect, below the composition root: builds the layer in a scope of its own that
 * lives as long as the effect (`Effect.scopedWith`, `Layer.buildWithScope`) and gives the effect the built services
 * (`Effect.provideContext`), so the layer is released when the effect ends. It is the form for a function, a test or a
 * test helper that needs a layer's services, where `Effect.provide(layer)` is refused outside an entry point
 * (`effecttsgo/strict-effect-provide`, `house/no-bare-layer-provide`). The services the layer does not provide stay in
 * the effect's requirements, `Scope` among them: the layer's scope is private, so a resource the effect itself acquires
 * with `Scope` is released by the caller's scope, not when `provideBuilt` ends. A failure of the layer fails the
 * effect.
 */
export const provideBuilt = <Provided, LayerFailure, LayerRequirements>(layer: Layer.Layer<Provided, LayerFailure, LayerRequirements>) => {
  return <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.scopedWith((scope) => {
      return Effect.flatMap(Layer.buildWithScope(layer, scope), (context) => {
        return Effect.provideContext(effect, context);
      });
    });
  };
};
