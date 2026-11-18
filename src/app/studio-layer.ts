import { type Effect, Layer } from 'effect';

import { CompositionService } from '@/app/studio-service';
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
import { Attachments, type ChatImages, type CredentialVault, Credentials, Generator, Ids, type ImageGenerator, Images, type ImageStore, type ResultStore, Results, Time, type TimeSource } from '@/shared/model/ports';

export interface Dependencies {
  chatImages: ChatImages;
  compositions: CompositionRepository;
  credentials: CredentialVault;
  generations: GenerationRepository;
  generator: ImageGenerator;
  ids: { next: Effect.Effect<string> };
  images: ImageStore;
  previewRenderer: PreviewRenderer;
  results: ResultStore;
  time: TimeSource;
}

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

/** Compile-time checked graph; no mutable service locator or unmanaged user runtime. */
export const studioLayer = (ports: Dependencies) => {
  const live = portsLayer(ports);
  const draftAccess = DraftAccess.layer.pipe(Layer.provideMerge(live));
  const generationAccess = GenerationAccess.layer.pipe(Layer.provideMerge(draftAccess));
  const drafts = DraftService.layer.pipe(Layer.provideMerge(generationAccess));
  const followUps = FollowUpService.layer.pipe(Layer.provideMerge(drafts));
  const generations = GenerationService.layer.pipe(Layer.provideMerge(followUps));
  const bulk = BulkService.layer.pipe(Layer.provideMerge(generations));
  const results = ResultService.layer.pipe(Layer.provide(generationAccess));
  const previews = PreviewService.layer.pipe(Layer.provide(generationAccess));
  const connection = ConnectionService.layer.pipe(Layer.provide(live));
  return CompositionService.layer.pipe(Layer.provide(Layer.mergeAll(bulk, results, previews, connection)));
};

export type StudioLayer = ReturnType<typeof studioLayer>;
