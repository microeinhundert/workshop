import { Layer } from 'effect';

import { CompositionService } from '@/app/studio-service';
import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { BulkService } from '@/features/generations/lib/bulk-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';

/**
 * Stacks the draft, generation, result and preview services; each service sees the services wired below it.
 */
const generationLayer = () => {
  const generationAccess = GenerationAccess.layer.pipe(Layer.provideMerge(DraftAccess.layer));
  const drafts = DraftService.layer.pipe(Layer.provideMerge(generationAccess));
  const followUps = FollowUpService.layer.pipe(Layer.provideMerge(drafts));
  const generations = GenerationService.layer.pipe(Layer.provideMerge(followUps));
  const bulk = BulkService.layer.pipe(Layer.provideMerge(generations));
  const results = ResultService.layer.pipe(Layer.provide(generationAccess));
  const previews = PreviewService.layer.pipe(Layer.provide(generationAccess));

  return Layer.mergeAll(bulk, results, previews);
};

/**
 * The Studio facade over every use case, built once per application on the global adapters (provider, chat
 * images, previews, randomness). The signed-in user's repositories are request-scoped, so the use cases resolve
 * them per call from the context each request provides.
 */
export const studioLayer = CompositionService.layer.pipe(Layer.provide(Layer.mergeAll(generationLayer(), ConnectionService.layer)));
