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
import type { ObjectBucket } from '@/shared/api/object-bucket';
import { systemTime } from '@/shared/api/system-time';
import { randomUuid } from '@/shared/lib/random-id';
import { IdentifierSchema } from '@/shared/model/identity';

export interface Environment {
  readonly BUCKET: ObjectBucket;
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
}

export type Overrides = Partial<Pick<Dependencies, 'chatImages' | 'generator' | 'ids' | 'previewRenderer' | 'time'>>;

/**
 * Paths served by the Effect HTTP router (MCP, API, images and downloads); everything else is a Remix page or asset.
 */
const API_PATH_PATTERN = /^\/(?:mcp(?:\/|$)|api\/|image\/|download\/)/u;

/**
 * Production id source: random UUIDs, replaceable in tests for deterministic ids.
 */
const RANDOM_IDS: Dependencies['ids'] = {
  next: Effect.map(randomUuid, (uuid) => {
    return IdentifierSchema.make(uuid);
  }),
};

/**
 * Selects the platform adapters for this environment once and returns a factory that
 * builds the Studio layer bound to one user's storage namespace and credentials.
 */
const createLayerFactory = (environment: Environment, overrides: Overrides) => {
  const generator = overrides.generator ?? new BflImageGenerator();
  const previewRenderer = overrides.previewRenderer ?? new ImagePreviewRenderer();

  /**
   * Builds the Studio layer for one authenticated user.
   */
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
      ids: overrides.ids ?? RANDOM_IDS,
      previewRenderer,
      time: overrides.time ?? systemTime,
    });
  };

  return layerFor;
};

/**
 * Only the composition root selects platform adapters and supplies dependency layers.
 * The returned handler sends API paths to the Effect HTTP router and everything else to the Remix frontend.
 */
export const createApplication = (environment: Environment, overrides: Overrides = {}) => {
  const layerFor = createLayerFactory(environment, overrides);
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

/**
 * The Cloudflare Worker entry point; it builds the application per request from the bound environment.
 */
const worker = {
  fetch: async (request: Request, environment: Environment) => {
    return await createApplication(environment)(request);
  },
};

export default worker;
