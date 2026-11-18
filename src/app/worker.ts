import type { R2Bucket } from '@cloudflare/workers-types';
import { Effect } from 'effect';
import { assetVersion, browserBoot, browserChunks, browserScript, styles } from 'studio:assets';

import { createStudioFrontend } from '@/app/http/frontend';
import { createHttpHandler } from '@/app/http/http-handler';
import { storageAdapters } from '@/app/r2-storage';
import { type Dependencies, studioLayer } from '@/app/studio-layer';
import { EncryptedCredentialVault } from '@/features/connections/api/credential-vault';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import { systemTime } from '@/shared/api/system-time';

export interface Environment {
  BUCKET: R2Bucket;
  CREDENTIAL_ENCRYPTION_KEY?: string;
}

export type Overrides = Partial<Pick<Dependencies, 'chatImages' | 'generator' | 'ids' | 'previewRenderer' | 'time'>>;

/** Only the composition root selects platform adapters and supplies dependency layers. */
export function createApplication(environment: Environment, overrides: Overrides = {}) {
  const generator = overrides.generator || new BflImageGenerator();
  const previewRenderer = overrides.previewRenderer || new ImagePreviewRenderer();
  const layerFor = (userId: string) => {
    const storage = storageAdapters(environment.BUCKET, userId);
    return studioLayer({
      ...storage,
      chatImages: overrides.chatImages || new ChatImageSource(),
      credentials: new EncryptedCredentialVault(storage.storage, {
        userId,
        encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY,
      }),
      generator,
      ids: overrides.ids || { next: Effect.sync(() => crypto.randomUUID()) },
      previewRenderer,
      time: overrides.time || systemTime,
    });
  };
  const api = createHttpHandler({ layerFor });
  const frontend = createStudioFrontend({
    boot: browserBoot,
    chunks: browserChunks,
    layerFor,
    script: browserScript,
    styles,
    version: assetVersion,
  });
  return async (request: Request) => {
    const path = new URL(request.url).pathname;
    return /^\/(?:mcp(?:\/|$)|api\/|image\/|download\/)/.test(path) ? api(request) : frontend(request);
  };
}

export default {
  fetch: async (request: Request, environment: Environment) => {
    return createApplication(environment)(request);
  },
};
