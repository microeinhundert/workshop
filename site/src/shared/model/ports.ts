import { Context, type Effect, type Option, type Redacted } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';
import type { AttachmentFileInput, Dimensions, ImageBytes } from '@/shared/model/images';

export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

export interface Page<Item> {
  readonly cursor: null | string;
  readonly items: readonly Item[];
}

export interface AssetMetadata {
  readonly etag?: string;
  readonly mime: string;
  readonly size: number;
}

export interface StoredAsset extends AssetMetadata {
  readonly body: ReadableStream<Uint8Array> | Uint8Array;
  readonly readBytes: Operation<Uint8Array>;
}

export interface ByteRange {
  readonly length: number;
  readonly offset: number;
}

export interface RangeImageSource {
  readonly read: (offset: number, length: number) => Operation<Uint8Array>;
  readonly size: number;
}

export interface ImageStore {
  readonly get: (id: string) => Operation<Option.Option<StoredAsset>>;
  readonly put: (id: string, value: ImageBytes) => Operation<void>;
}

export interface ResultStore {
  readonly get: (ref: GenerationRef, range?: ByteRange) => Operation<Option.Option<StoredAsset>>;
  readonly getPreview: (ref: GenerationRef, key: string) => Operation<Option.Option<StoredAsset>>;
  readonly head: (ref: GenerationRef) => Operation<Option.Option<AssetMetadata>>;
  readonly previewInfo: (ref: GenerationRef, version: string) => Operation<Option.Option<Dimensions>>;
  readonly put: (ref: GenerationRef, value: ImageBytes) => Operation<void>;
  readonly putPreview: (ref: GenerationRef, key: string, value: ImageBytes) => Operation<void>;
  readonly remove: (ref: GenerationRef) => Operation<void>;
  readonly removePreviews: (ref: GenerationRef) => Operation<void>;
  readonly savePreviewInfo: (ref: GenerationRef, version: string, value: Dimensions) => Operation<void>;
}

export interface CredentialVault {
  readonly configured: Operation<boolean>;
  readonly get: Operation<Option.Option<Redacted.Redacted>>;
  readonly remove: Operation<void>;
  readonly save: (value: Redacted.Redacted) => Operation<void>;
}

export interface ChatImages {
  readonly download: (file: AttachmentFileInput) => Operation<ImageBytes>;
}

/**
 * The signed-in user's uploaded image store. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Images extends Context.Service<Images, ImageStore>()('flux-person-compose-studio/shared/model/ports/Images') {}

/**
 * The signed-in user's result image store. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Results extends Context.Service<Results, ResultStore>()('flux-person-compose-studio/shared/model/ports/Results') {}

/**
 * The signed-in user's credential vault. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Credentials extends Context.Service<Credentials, CredentialVault>()('flux-person-compose-studio/shared/model/ports/Credentials') {}

export class Attachments extends Context.Service<Attachments, ChatImages>()('flux-person-compose-studio/shared/model/ports/Attachments') {}
