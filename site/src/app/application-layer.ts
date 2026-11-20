import { Layer } from 'effect';
import { Aead } from 'effect/crypto';

import { type Overrides, selectLayer } from '@/app/layer-overrides';
import { platformLayer } from '@/app/platform-layer';
import { studioLayer } from '@/app/studio-layer';
import { measuredKeyVerifier } from '@/features/connections/lib/measured-key-verifier';
import { ConnectionEvents, ConnectionEventSchema } from '@/features/connections/model/connection-events';
import { KeyVerification } from '@/features/connections/model/key-verification';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { Attachments } from '@/features/drafts/model/chat-images';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { measuredGenerator } from '@/features/generations/lib/measured-generator';
import { GenerationEvents, GenerationEventSchema } from '@/features/generations/model/generation-events';
import { Generator } from '@/features/generations/model/image-generator';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import { PreviewImages } from '@/features/results/model/preview-renderer';
import { loggedDomainEvents } from '@/shared/lib/domain-event-bus';

/**
 * The provider adapters below, wrapped so every call is measured on the provider metrics.
 */
const MEASURED_PROVIDER = Layer.mergeAll(Layer.effect(Generator, Generator.useSync(measuredGenerator)), Layer.effect(KeyVerification, KeyVerification.useSync(measuredKeyVerifier)));

/**
 * The BFL provider adapters for generations and key checks, with every call measured on the provider metrics.
 */
const MEASURED_BFL_PROVIDER = MEASURED_PROVIDER.pipe(Layer.provide(Layer.mergeAll(BflImageGenerator.layer, BflImageGenerator.keyVerificationLayer)));

/**
 * The application-wide adapters: the BFL provider, chat image downloads, preview rendering and credential crypto.
 */
const adapterLayer = (overrides: Overrides) => {
  return Layer.mergeAll(
    MEASURED_BFL_PROVIDER,
    selectLayer(Attachments, overrides.chatImages, ChatImageSource.layer),
    Layer.succeed(PreviewImages, overrides.previewRenderer ?? new ImagePreviewRenderer()),
    Aead.layerWebCrypto,
  );
};

/**
 * The event buses of the slices that announce domain events, each with its logging subscriber.
 */
const DOMAIN_EVENTS = Layer.mergeAll(loggedDomainEvents(ConnectionEvents, ConnectionEventSchema), loggedDomainEvents(GenerationEvents, GenerationEventSchema));

/**
 * Composes the whole application once: the Studio facade on its adapters, the domain event buses with their logging
 * subscribers, and the platform services.
 */
export const applicationLayer = (overrides: Overrides) => {
  return studioLayer.pipe(Layer.provideMerge(Layer.mergeAll(adapterLayer(overrides), DOMAIN_EVENTS)), Layer.provideMerge(platformLayer(overrides)));
};
