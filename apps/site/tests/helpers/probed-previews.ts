import { Deferred, Effect, Layer, Match, MutableRef } from 'effect';

import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * How the probed renderer treats the previews it is asked to render: as the real renderer does, counting each render,
 * holding each at the read of the original, under the codec permit, until it is interrupted, or crashing.
 */
export type RenderMode = 'count' | 'crash' | 'real' | 'stall';

/**
 * What a test reads of the probed renderer: the renders asked of it while counting or stalling, whether a render held
 * under the permit has begun and whether one was interrupted.
 */
export interface RenderProbe {
  readonly entered: Deferred.Deferred<void>;
  readonly interrupted: MutableRef.MutableRef<boolean>;
  readonly mode: MutableRef.MutableRef<RenderMode>;
  readonly renders: MutableRef.MutableRef<number>;
}

/**
 * The read of an original that begins, tells the probe and then never ends, as a read of storage that stalls.
 */
const stalledOriginal = (probe: RenderProbe): Operation<Uint8Array> => {
  return Deferred.succeed(probe.entered, undefined).pipe(
    Effect.andThen(Effect.never),
    Effect.onInterrupt(() => {
      return Effect.sync(() => {
        MutableRef.set(probe.interrupted, true);
      });
    }),
  );
};

/**
 * Counts a render the probe is asked for while it is not in the `real` mode.
 */
const countRender = (probe: RenderProbe) => {
  if (MutableRef.get(probe.mode) !== 'real') {
    MutableRef.increment(probe.renders);
  }
};

/**
 * The preview renderer the probe steers, rendering as the real one does unless its mode says otherwise.
 */
const steeredRenderer = (probe: RenderProbe, real: PreviewRenderer): PreviewRenderer => {
  return {
    inspect: (source) => {
      return real.inspect(source);
    },
    render: (original, spec, isNeeded) => {
      countRender(probe);

      return probe.mode.pipe(
        MutableRef.get,
        Match.value,
        Match.when('crash', () => {
          return Effect.die('The codec crashed.');
        }),
        Match.when('stall', () => {
          return real.render(stalledOriginal(probe), spec, isNeeded);
        }),
        Match.orElse(() => {
          return real.render(original, spec, isNeeded);
        }),
      );
    },
  };
};

/**
 * The real preview renderer behind a probe the test steers: in the `real` mode it renders as deployed, in `count` it
 * counts the renders, in `stall` the read of each original under its codec permit never ends and in `crash` a render
 * dies. Returned with the layer that replaces the application's renderer by it.
 */
export const probedPreviews = Effect.gen(function* () {
  const probe: RenderProbe = {
    entered: yield* Deferred.make<void>(),
    interrupted: MutableRef.make(false),
    mode: MutableRef.make<RenderMode>('real'),
    renders: MutableRef.make(0),
  };

  const layer = Layer.effect(
    PreviewImages,
    CodecPermit.useSync((codecPermit) => {
      return PreviewImages.of(steeredRenderer(probe, new ImagePreviewRenderer(codecPermit)));
    }),
  ).pipe(Layer.provide(CodecPermit.layer));

  return {
    layer,
    probe,
  };
});
