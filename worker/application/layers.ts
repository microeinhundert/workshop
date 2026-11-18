import { Effect, Layer } from 'effect';
import {
  Compositions,
  Generations,
  Images,
  Results,
  Credentials,
  Generator,
  PreviewImages,
  Attachments,
  Time,
  Ids,
} from './ports.ts';
import type {
  CompositionRepository,
  GenerationRepository,
  ImageStore,
  ResultStore,
  CredentialVault,
  ImageGenerator,
  PreviewRenderer,
  ChatImages,
  TimeSource,
} from './ports.ts';
import { RecordAccess } from './record-access.ts';
import { DraftService } from './draft-service.ts';
import { GenerationService } from './generation-service.ts';
import { BulkService } from './bulk-service.ts';
import { ResultService } from './result-service.ts';
import { PreviewService } from './preview-service.ts';
import { ConnectionService } from './connection-service.ts';
import { CompositionService } from './composition-service.ts';
export interface Dependencies {
  compositions: CompositionRepository;
  generations: GenerationRepository;
  images: ImageStore;
  results: ResultStore;
  credentials: CredentialVault;
  generator: ImageGenerator;
  previewRenderer: PreviewRenderer;
  chatImages: ChatImages;
  time: TimeSource;
  ids: { next: Effect.Effect<string> };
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
  const access = RecordAccess.layer.pipe(Layer.provideMerge(live));
  const drafts = DraftService.layer.pipe(Layer.provideMerge(access));
  const generation = GenerationService.layer.pipe(Layer.provideMerge(drafts));
  const bulk = BulkService.layer.pipe(Layer.provideMerge(generation));
  return CompositionService.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        bulk,
        ResultService.layer.pipe(Layer.provide(access)),
        PreviewService.layer.pipe(Layer.provide(access)),
        ConnectionService.layer.pipe(Layer.provide(live)),
      ),
    ),
  );
}
export type StudioLayer = ReturnType<typeof studioLayer>;
