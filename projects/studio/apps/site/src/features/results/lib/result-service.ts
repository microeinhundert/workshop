import { Context, Effect, Layer } from 'effect';

import { resultDescriptor, StoredResult } from '#src/features/generations/lib/stored-result.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { sceneCreditField } from '#src/shared/model/scene-credit.ts';

/**
 * Builds the result use cases: the result descriptor and the original download.
 */
const make = Effect.gen(function* () {
  const storedResult = yield* StoredResult;

  /**
   * Describes a finished generation's stored result.
   */
  const result = Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const ready = yield* storedResult.ready(ref);

    return resultDescriptor(ready);
  });

  /**
   * Returns the stored original of a finished generation with the credit of its scene, when the scene came from a
   * snapshot.
   */
  const download = Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const ready = yield* storedResult.ready(ref);

    return {
      ...sceneCreditField(ready.generation.input?.scene),
      asset: yield* ready.original,
    };
  });

  return {
    download,
    result,
  };
});

/**
 * Describes and downloads the stored results of finished generations.
 */
export class ResultService extends Context.Service<ResultService>()('@microeinhundert/studio-site/features/results/lib/result-service/ResultService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
