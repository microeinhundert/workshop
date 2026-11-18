import { type Effect, Layer } from 'effect';

import { CompositionService } from '@/app/studio-service';
import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { Compositions } from '@/features/drafts/model/ports';
import type { CompositionRepository } from '@/features/drafts/model/ports';
import { BulkService } from '@/features/generations/lib/bulk-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { Generations } from '@/features/generations/model/ports';
import type { GenerationRepository } from '@/features/generations/model/ports';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';
import { PreviewImages } from '@/features/results/model/ports';
import type { PreviewRenderer } from '@/features/results/model/ports';
import { Attachments, Credentials, Generator, Ids, Images, Results, Time } from '@/shared/model/ports';
import type { ChatImages, CredentialVault, ImageGenerator, ImageStore, ResultStore, TimeSource } from '@/shared/model/ports';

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

/** Compile-time checked graph; no mutable service locator or unmanaged user runtime. */
export function studioLayer(ports: Dependencies) {
  const live = Layer.mergeAll(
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
  const draftAccess = DraftAccess.layer.pipe(Layer.provideMerge(live));
  const access = GenerationAccess.layer.pipe(Layer.provideMerge(draftAccess));
  const drafts = DraftService.layer.pipe(Layer.provideMerge(access));
  const followUps = FollowUpService.layer.pipe(Layer.provideMerge(drafts));
  const generation = GenerationService.layer.pipe(Layer.provideMerge(followUps));
  const bulk = BulkService.layer.pipe(Layer.provideMerge(generation));
  return CompositionService.layer.pipe(
    Layer.provide(Layer.mergeAll(bulk, ResultService.layer.pipe(Layer.provide(access)), PreviewService.layer.pipe(Layer.provide(access)), ConnectionService.layer.pipe(Layer.provide(live)))),
  );
}

export type StudioLayer = ReturnType<typeof studioLayer>;
