import { Context, type Effect } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';
import type { AttachmentFileInput, Dimensions, ImageBytes, ImageReference, ProviderObservation, ProviderSubmission } from '@/shared/model/types';

export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

export interface Page<Item> {
  cursor: null | string;
  items: Item[];
}

export interface AssetMetadata {
  etag?: string;
  mime: string;
  size: number;
}

export interface StoredAsset extends AssetMetadata {
  body: ReadableStream<Uint8Array> | Uint8Array;
  readBytes: () => Operation<Uint8Array>;
}

export interface ByteRange {
  length: number;
  offset: number;
}

export interface RangeImageSource {
  read: (offset: number, length: number) => Operation<Uint8Array>;
  size: number;
}

export type GenerationImages = Record<string, ImageReference & { asset: StoredAsset }>;

export interface ImageStore {
  get: (id: string) => Operation<null | StoredAsset>;
  put: (id: string, value: ImageBytes) => Operation<void>;
}

export interface ResultStore {
  get: (ref: GenerationRef, range?: ByteRange) => Operation<null | StoredAsset>;
  getPreview: (ref: GenerationRef, key: string) => Operation<null | StoredAsset>;
  head: (ref: GenerationRef) => Operation<AssetMetadata | null>;
  previewInfo: (ref: GenerationRef, version: string) => Operation<Dimensions | null>;
  put: (ref: GenerationRef, value: ImageBytes) => Operation<void>;
  putPreview: (ref: GenerationRef, key: string, value: ImageBytes) => Operation<void>;
  remove: (ref: GenerationRef) => Operation<void>;
  removePreviews: (ref: GenerationRef) => Operation<void>;
  savePreviewInfo: (ref: GenerationRef, version: string, value: Dimensions) => Operation<void>;
}

export interface CredentialVault {
  configured: () => Operation<boolean>;
  get: () => Operation<null | string>;
  remove: () => Operation<void>;
  save: (value: string) => Operation<void>;
}

export interface ImageGenerator {
  download: (url: string | undefined) => Operation<ImageBytes>;
  poll: (url: string, key: string, timeout?: number) => Operation<ProviderObservation>;
  recoverUrl: (url: string, key: string) => Operation<null | string>;
  submit: (input: { images: GenerationImages; prompt: string; resolution: string }, key: string) => Operation<ProviderSubmission>;
  verify: (key: string) => Operation<void>;
}

export interface ChatImages {
  download: (file: AttachmentFileInput) => Operation<ImageBytes>;
}

export interface TimeSource {
  millis: Effect.Effect<number>;
  sleep: (milliseconds: number) => Effect.Effect<void>;
  timestamp: Effect.Effect<string>;
}

export class Images extends Context.Service<Images, ImageStore>()('Studio/Images') {}

export class Results extends Context.Service<Results, ResultStore>()('Studio/Results') {}

export class Credentials extends Context.Service<Credentials, CredentialVault>()('Studio/Credentials') {}

export class Generator extends Context.Service<Generator, ImageGenerator>()('Studio/Generator') {}

export class Attachments extends Context.Service<Attachments, ChatImages>()('Studio/Attachments') {}

export class Time extends Context.Service<Time, TimeSource>()('Studio/Time') {}

export class Ids extends Context.Service<Ids, { next: Effect.Effect<string> }>()('Studio/Ids') {}
