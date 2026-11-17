import html from './studio.html';
import resultHtml from './result.html';
import galleryHtml from './generations.html';
import batchHtml from './batch.html';
import { CompositionService } from './application/composition-service.js';
import { createHttpHandler } from './adapters/inbound/http.js';
import { storageAdapters } from './adapters/outbound/r2-storage.js';
import { EncryptedCredentialVault } from './adapters/outbound/credential-vault.js';
import { BflImageGenerator } from './adapters/outbound/bfl-generator.js';
import { ChatImageSource } from './adapters/outbound/chat-image-source.js';
import { ImagePreviewRenderer } from './adapters/outbound/image-preview-renderer.js';
import { PollingClock } from './adapters/outbound/polling-clock.js';

/** Composition root: the only place that knows both the ports and adapters. */
export function createApplication(environment, overrides = {}) {
  const generator = overrides.generator || new BflImageGenerator();
  const serviceFor = (userId) => {
    const storage = storageAdapters(environment.BUCKET, userId);
    return new CompositionService({
      compositions: storage.compositions,
      generations: storage.generations,
      images: storage.images,
      results: storage.results,
      credentials: new EncryptedCredentialVault(storage.storage, {
        userId,
        encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY,
      }),
      generator,
      previewRenderer: overrides.previewRenderer || new ImagePreviewRenderer(),
      pollingClock: overrides.pollingClock || new PollingClock(),
      chatImages: overrides.chatImages || new ChatImageSource(),
      ids: overrides.ids || (() => crypto.randomUUID()),
      now: overrides.now || (() => new Date().toISOString()),
    });
  };
  return createHttpHandler({ serviceFor, html, resultHtml, galleryHtml, batchHtml });
}

export default {
  fetch(request, environment) {
    return createApplication(environment)(request);
  },
};
