import { Layer } from 'effect';

import { StudioService } from '@/app/lib/studio-service';
import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { StoredResult } from '@/features/generations/lib/stored-result';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';

/**
 * Stacks the draft, generation, stored result, result and preview services; each service sees the services wired below it.
 */
const generationLayer = () => {
  const generationAccess = GenerationAccess.layerNoDeps.pipe(Layer.provideMerge(DraftAccess.layer));
  const storedResult = StoredResult.layerNoDeps.pipe(Layer.provideMerge(generationAccess));
  const drafts = DraftService.layerNoDeps.pipe(Layer.provideMerge(storedResult));
  const followUps = FollowUpService.layerNoDeps.pipe(Layer.provideMerge(drafts));
  const generations = GenerationService.layerNoDeps.pipe(Layer.provideMerge(followUps));
  const results = ResultService.layerNoDeps.pipe(Layer.provide(storedResult));
  const previews = PreviewService.layerNoDeps.pipe(Layer.provide(storedResult));

  return Layer.mergeAll(generations, results, previews);
};

/**
 * The Studio facade over every use case, built once per application on the global adapters (provider, chat
 * images, previews, randomness). The signed-in user's repositories are request-scoped, so the use cases resolve
 * them per call from the context each request provides.
 */
export const studioLayer = StudioService.layerNoDeps.pipe(Layer.provide(Layer.mergeAll(generationLayer(), ConnectionService.layerNoDeps)));
