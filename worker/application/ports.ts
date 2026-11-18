import { Context, Effect } from 'effect';
import type { Composition } from '../domain/composition.ts';
import type { Generation } from '../domain/generation.ts';
import type { BulkGeneration } from '../domain/bulk-generation.ts';
import type { GenerationRef } from '../domain/identity.ts';
import type {
  Dimensions,
  ImageBytes,
  ImageReference,
  ProviderObservation,
  ProviderSubmission,
} from '../domain/types.ts';
import type { StudioFailure } from './errors.ts';
import type { PreviewSpec } from './preview-policy.ts';

export type Operation<A> = Effect.Effect<A, StudioFailure>;
export type GenerationRecord = Generation | BulkGeneration;
export interface Page<A> {
  items: A[];
  cursor: string | null;
}
export interface AssetMetadata {
  mime: string;
  size: number;
  etag?: string;
}
export interface StoredAsset extends AssetMetadata {
  body: ReadableStream<Uint8Array> | Uint8Array;
  readBytes: () => Operation<Uint8Array>;
}
export interface ByteRange {
  offset: number;
  length: number;
}
export interface RangeImageSource {
  size: number;
  read: (offset: number, length: number) => Operation<Uint8Array>;
}
export type GenerationImages = Record<string, ImageReference & { asset: StoredAsset }>;
export interface CompositionRepository {
  markSubmitted: (id: string, requestId: string, now: string) => Operation<void>;
  get: (id: string) => Operation<Composition | null>;
  save: (value: Composition) => Operation<void>;
  list: () => Operation<Composition[]>;
}
export interface GenerationRepository {
  get: (ref: GenerationRef) => Operation<GenerationRecord | null>;
  save: (value: GenerationRecord) => Operation<boolean>;
  claim: (value: GenerationRecord) => Operation<boolean>;
  list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
}
export interface ImageStore {
  get: (id: string) => Operation<StoredAsset | null>;
  put: (id: string, value: ImageBytes) => Operation<void>;
}
export interface ResultStore {
  get: (ref: GenerationRef, range?: ByteRange) => Operation<StoredAsset | null>;
  head: (ref: GenerationRef) => Operation<AssetMetadata | null>;
  put: (ref: GenerationRef, value: ImageBytes) => Operation<void>;
  remove: (ref: GenerationRef) => Operation<void>;
  getPreview: (ref: GenerationRef, key: string) => Operation<StoredAsset | null>;
  putPreview: (ref: GenerationRef, key: string, value: ImageBytes) => Operation<void>;
  previewInfo: (ref: GenerationRef, version: string) => Operation<Dimensions | null>;
  savePreviewInfo: (
    ref: GenerationRef,
    version: string,
    value: Dimensions,
  ) => Operation<void>;
  removePreviews: (ref: GenerationRef) => Operation<void>;
}
export interface CredentialVault {
  configured: () => Operation<boolean>;
  get: () => Operation<string | null>;
  save: (value: string) => Operation<void>;
  remove: () => Operation<void>;
}
export interface ImageGenerator {
  verify: (key: string) => Operation<void>;
  submit: (
    input: { prompt: string; images: GenerationImages; resolution: string },
    key: string,
  ) => Operation<ProviderSubmission>;
  poll: (url: string, key: string, timeout?: number) => Operation<ProviderObservation>;
  download: (url: string | undefined) => Operation<ImageBytes>;
  recoverUrl: (url: string, key: string) => Operation<string | null>;
}
export interface PreviewRenderer {
  inspect: (source: RangeImageSource) => Operation<Dimensions>;
  render: (source: RangeImageSource, spec: PreviewSpec) => Operation<ImageBytes>;
}
export interface ChatImages {
  download: (file: unknown) => Operation<ImageBytes>;
}
export interface TimeSource {
  millis: Effect.Effect<number>;
  timestamp: Effect.Effect<string>;
  sleep: (ms: number) => Effect.Effect<void>;
}
export class Compositions extends Context.Service<
  Compositions,
  CompositionRepository
>()('Studio/Compositions') {}
export class Generations extends Context.Service<Generations, GenerationRepository>()(
  'Studio/Generations',
) {}
export class Images extends Context.Service<Images, ImageStore>()('Studio/Images') {}
export class Results extends Context.Service<Results, ResultStore>()(
  'Studio/Results',
) {}
export class Credentials extends Context.Service<Credentials, CredentialVault>()(
  'Studio/Credentials',
) {}
export class Generator extends Context.Service<Generator, ImageGenerator>()(
  'Studio/Generator',
) {}
export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()(
  'Studio/PreviewImages',
) {}
export class Attachments extends Context.Service<Attachments, ChatImages>()(
  'Studio/Attachments',
) {}
export class Time extends Context.Service<Time, TimeSource>()('Studio/Time') {}
export class Ids extends Context.Service<Ids, { next: Effect.Effect<string> }>()(
  'Studio/Ids',
) {}
