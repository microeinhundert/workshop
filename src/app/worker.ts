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

const API_PATH_PATTERN = /^\/(?:mcp(?:\/|$)|api\/|image\/|download\/)/u;

const randomIds: Dependencies['ids'] = {
  next: Effect.sync(() => {
    return crypto.randomUUID();
  }),
};

/** Only the composition root selects platform adapters and supplies dependency layers. */
export const createApplication = (environment: Environment, overrides: Overrides = {}) => {
  const generator = overrides.generator ?? new BflImageGenerator();
  const previewRenderer = overrides.previewRenderer ?? new ImagePreviewRenderer();
  const layerFor = (userId: string) => {
    const storage = storageAdapters(environment.BUCKET, userId);
    return studioLayer({
      ...storage,
      chatImages: overrides.chatImages ?? new ChatImageSource(),
      credentials: new EncryptedCredentialVault(storage.storage, {
        encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY,
        userId,
      }),
      generator,
      ids: overrides.ids ?? randomIds,
      previewRenderer,
      time: overrides.time ?? systemTime,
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
    if (API_PATH_PATTERN.test(new URL(request.url).pathname)) {
      return await api(request);
    }
    return await frontend(request);
  };
};

const worker = {
  fetch: async (request: Request, environment: Environment) => {
    return await createApplication(environment)(request);
  },
};

export default worker;
