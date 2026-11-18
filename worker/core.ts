import type { R2Bucket } from '@cloudflare/workers-types';
import { Effect } from 'effect';
import {
  browserScript,
  browserBoot,
  browserChunks,
  styles,
  assetVersion,
} from 'studio:assets';
import { createStudioFrontend } from './adapters/inbound/frontend.tsx';
import { studioLayer, type Dependencies } from './application/layers.ts';
import { createHttpHandler } from './adapters/inbound/http.ts';
import { storageAdapters } from './adapters/outbound/r2-storage.ts';
import { EncryptedCredentialVault } from './adapters/outbound/credential-vault.ts';
import { BflImageGenerator } from './adapters/outbound/bfl-generator.ts';
import { ChatImageSource } from './adapters/outbound/chat-image-source.ts';
import { ImagePreviewRenderer } from './adapters/outbound/image-preview-renderer.ts';
import { systemTime } from './adapters/outbound/polling-clock.ts';
export interface Environment {
  BUCKET: R2Bucket;
  CREDENTIAL_ENCRYPTION_KEY?: string;
}
export type Overrides = Partial<
  Pick<Dependencies, 'generator' | 'previewRenderer' | 'chatImages' | 'time' | 'ids'>
>;
/** Only the composition root selects platform adapters and supplies dependency layers. */
export function createApplication(environment: Environment, overrides: Overrides = {}) {
  const generator = overrides.generator || new BflImageGenerator(),
    previewRenderer = overrides.previewRenderer || new ImagePreviewRenderer();
  const layerFor = (userId: string) => {
    const storage = storageAdapters(environment.BUCKET, userId);
    return studioLayer({
      ...storage,
      generator,
      previewRenderer,
      credentials: new EncryptedCredentialVault(storage.storage, {
        userId,
        encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY,
      }),
      chatImages: overrides.chatImages || new ChatImageSource(),
      time: overrides.time || systemTime,
      ids: overrides.ids || { next: Effect.sync(() => crypto.randomUUID()) },
    });
  };
  const api = createHttpHandler({ layerFor });
  const frontend = createStudioFrontend({
    layerFor,
    script: browserScript,
    boot: browserBoot,
    chunks: browserChunks,
    styles,
    version: assetVersion,
  });
  return (request: Request) => {
    const path = new URL(request.url).pathname;
    return /^\/(?:mcp(?:\/|$)|api\/|image\/|download\/)/.test(path)
      ? api(request)
      : frontend(request);
  };
}
export default {
  fetch: (request: Request, environment: Environment) =>
    createApplication(environment)(request),
};
