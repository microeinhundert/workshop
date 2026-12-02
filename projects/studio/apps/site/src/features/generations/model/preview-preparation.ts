import { Context, Effect, MutableRef } from 'effect';

import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Results } from '#src/shared/model/result-store.ts';

/**
 * Port that prepares the previews of a freshly stored result, so its first viewer finds them rendered. Preparing has
 * no typed failure: a preview that cannot be rendered now is rendered when it is first requested. It reads the signed-in user's
 * records and result store, which the calling request provides.
 */
export interface PreviewPreparing {
  readonly prepare: (ref: GenerationRef) => Effect.Effect<void, never, Compositions | Generations | Results>;
}

/**
 * A preparation that prepares the previews of the first result it is asked for and skips every later one, so a check
 * of several generations in one request renders the previews of at most one; the others render on first request.
 */
export const preparingOnce = (preparation: PreviewPreparing): PreviewPreparing => {
  const isSpent = MutableRef.make(false);

  return {
    prepare: (ref) => {
      return Effect.suspend(() => {
        if (MutableRef.getAndSet(isSpent, true)) {
          return Effect.void;
        }

        return preparation.prepare(ref);
      });
    },
  };
};

/**
 * The preview preparation service the generation checks depend on.
 */
export class PreviewPreparation extends Context.Service<PreviewPreparation, PreviewPreparing>()('@microeinhundert/studio-site/features/generations/model/preview-preparation/PreviewPreparation') {}
