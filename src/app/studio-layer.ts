import { type Effect, Layer } from 'effect';

import { CompositionService, type StudioLayer } from '@/app/studio-service';
import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { type CompositionRepository, Compositions } from '@/features/drafts/model/ports';
import { BulkService } from '@/features/generations/lib/bulk-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { type GenerationRepository, Generations } from '@/features/generations/model/ports';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';
import { PreviewImages, type PreviewRenderer } from '@/features/results/model/ports';
import type { Identifier } from '@/shared/model/identity';
import { Attachments, type ChatImages, Credentials, type CredentialVault, Generator, Ids, type ImageGenerator, Images, type ImageStore, Results, type ResultStore, Time, type TimeSource } from '@/shared/model/ports';

export interface Dependencies {
  readonly chatImages: ChatImages;
  readonly compositions: CompositionRepository;
  readonly credentials: CredentialVault;
  readonly generations: GenerationRepository;
  readonly generator: ImageGenerator;
  readonly ids: { readonly next: Effect.Effect<Identifier> };
  readonly images: ImageStore;
  readonly previewRenderer: PreviewRenderer;
  readonly results: ResultStore;
  readonly time: TimeSource;
}

/**
 * Turns the selected adapter instances into the layers that satisfy each domain port.
 */
const portsLayer = (ports: Dependencies) => {
  return Layer.mergeAll(
    Layer.succeed(Compositions, ports.compositions),
    Layer.succeed(Generations, ports.generations),
    Layer.succeed(Images, ports.images),
    Layer.succeed(Results, ports.results),
    Layer.succeed(Credentials, ports.credentials),
    Layer.succeed(Generator, ports.generator),
    Layer.succeed(PreviewImages, ports.previewRenderer),
    Layer.succeed(Attachments, ports.chatImages),
    Layer.succeed(Time, ports.time),
    Layer.succeed(Ids, ports.ids),
  );
};

/**
 * Stacks the draft, generation, result and preview services on top of the adapters; each service sees the
 * services wired below it.
 */
const generationLayer = (live: ReturnType<typeof portsLayer>) => {
  const draftAccess = DraftAccess.layer.pipe(Layer.provideMerge(live));
  const generationAccess = GenerationAccess.layer.pipe(Layer.provideMerge(draftAccess));
  const drafts = DraftService.layer.pipe(Layer.provideMerge(generationAccess));
  const followUps = FollowUpService.layer.pipe(Layer.provideMerge(drafts));
  const generations = GenerationService.layer.pipe(Layer.provideMerge(followUps));
  const bulk = BulkService.layer.pipe(Layer.provideMerge(generations));
  const results = ResultService.layer.pipe(Layer.provide(generationAccess));
  const previews = PreviewService.layer.pipe(Layer.provide(generationAccess));

  return Layer.mergeAll(bulk, results, previews);
};

/**
 * Wires the use-case services on top of the given adapters into one compile-time checked graph,
 * without a mutable service locator or an unmanaged per-user runtime.
 */
export const studioLayer = (ports: Dependencies): StudioLayer => {
  const live = portsLayer(ports);
  const connection = ConnectionService.layer.pipe(Layer.provide(live));

  return CompositionService.layer.pipe(Layer.provide(Layer.mergeAll(generationLayer(live), connection)));
};
