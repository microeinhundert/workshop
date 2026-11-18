import type { R2Bucket } from '@cloudflare/workers-types';
import { Effect } from 'effect';
import { browserScript, browserBoot, browserChunks, styles, assetVersion } from 'studio:assets';

import { createStudioFrontend } from '@/app/http/frontend';
import { createHttpHandler } from '@/app/http/http-handler';
import { storageAdapters } from '@/app/r2-storage';
import { studioLayer, type Dependencies } from '@/app/studio-layer';
import { EncryptedCredentialVault } from '@/features/connections/api/credential-vault';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import { systemTime } from '@/shared/api/system-time';
export interface Environment {
  BUCKET: R2Bucket;
  CREDENTIAL_ENCRYPTION_KEY?: string;
}
export type Overrides = Partial<Pick<Dependencies, 'generator' | 'previewRenderer' | 'chatImages' | 'time' | 'ids'>>;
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
    return /^\/(?:mcp(?:\/|$)|api\/|image\/|download\/)/.test(path) ? api(request) : frontend(request);
  };
}
export default {
  fetch: (request: Request, environment: Environment) => createApplication(environment)(request),
};
