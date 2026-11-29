import { CommonsProvider } from '@studio/image-search/features/commons/api/commons-provider.ts';
import { Layer } from 'effect';
import { Aead } from 'effect/crypto';
import { HttpClient } from 'effect/http';

import { platformLayer } from '#src/app/platform-layer.ts';
import { Databases } from '#src/app/request-database.ts';
import { studioLayer } from '#src/app/studio-layer.ts';
import { measuredKeyVerifier } from '#src/features/connections/lib/measured-key-verifier.ts';
import { ConnectionEvents, ConnectionEventSchema } from '#src/features/connections/model/connection-events.ts';
import { KeyVerification } from '#src/features/connections/model/key-verification.ts';
import { BoundedReferencePreview } from '#src/features/drafts/api/bounded-reference-preview.ts';
import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { UprightJpegNormalizer } from '#src/features/drafts/api/upright-jpeg-normalizer.ts';
import { BflImageGenerator } from '#src/features/generations/api/bfl-generator.ts';
import { SceneFaceBlur } from '#src/features/generations/api/scene-face-blur.ts';
import { measuredGenerator } from '#src/features/generations/lib/measured-generator.ts';
import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { Generator } from '#src/features/generations/model/image-generator.ts';
import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { outboundTransport } from '#src/shared/api/outbound-http-client.ts';
import { loggedDomainEvents } from '#src/shared/lib/domain-event-bus.ts';

/**
 * The provider adapters below, wrapped so every call is measured on the provider metrics.
 */
const MEASURED_PROVIDER = Layer.mergeAll(Layer.effect(Generator, Generator.useSync(measuredGenerator)), Layer.effect(KeyVerification, KeyVerification.useSync(measuredKeyVerifier)));

/**
 * The BFL provider adapters for generations and key checks, with every call measured on the provider metrics.
 */
const MEASURED_BFL_PROVIDER = MEASURED_PROVIDER.pipe(Layer.provide(Layer.mergeAll(BflImageGenerator.layerNoDeps, BflImageGenerator.keyVerificationLayerNoDeps)));

/**
 * The image adapters, which share one codec permit: chat image downloads, image normalization, reference previews,
 * scene face blurring and preview rendering.
 */
const IMAGE_ADAPTERS = Layer.mergeAll(ChatImageSource.layerNoDeps, UprightJpegNormalizer.layerNoDeps, BoundedReferencePreview.layerNoDeps, SceneFaceBlur.layerNoDeps, ImagePreviewRenderer.layerNoDeps).pipe(Layer.provide(CodecPermit.layer));

/**
 * The Snapshot Finder's Wikimedia Commons provider on the outbound HTTP client, which follows no redirect and sends no
 * trace headers to Wikimedia.
 */
const COMMONS_PROVIDER = CommonsProvider.layerNoDeps.pipe(Layer.provide(Layer.effect(HttpClient.HttpClient, HttpClient.HttpClient.useSync(outboundTransport))));

/**
 * The application-wide adapters: the BFL provider, the image adapters and the Snapshot Finder's Commons provider.
 */
const ADAPTERS = Layer.mergeAll(MEASURED_BFL_PROVIDER, IMAGE_ADAPTERS, COMMONS_PROVIDER);

/**
 * The event buses of the slices that announce domain events; each logs the events it publishes.
 */
const DOMAIN_EVENTS = Layer.mergeAll(loggedDomainEvents(ConnectionEvents, ConnectionEventSchema), loggedDomainEvents(GenerationEvents, GenerationEventSchema));

/**
 * Composes the whole application once. The Studio facade is built on its adapters and domain event buses, which
 * stay private to it (`Layer.provide`); the credential crypto and the platform services are exposed to the programs
 * of every request (`Layer.provideMerge`). A test passes `replacements` to swap platform services or adapters for
 * its own (`Layer.succeed(Clock.Clock, clock)`); the deployed Worker passes none. Merged last at every level, a
 * replacement takes the place of the service of the same key, and the shared memo map builds it once.
 */
export const applicationLayer = (replacements: Layer.Layer<never> = Layer.empty) => {
  return studioLayer.pipe(Layer.provide(Layer.mergeAll(ADAPTERS, DOMAIN_EVENTS, replacements)), Layer.provideMerge(Layer.merge(Aead.layerWebCrypto, replacements)), Layer.provideMerge(Layer.mergeAll(platformLayer, Databases.layer, replacements)));
};
