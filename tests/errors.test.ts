import { layer } from '@effect/vitest';
import { assertInstanceOf, assertTrue, strictEqual } from '@effect/vitest/utils';
import { Cause, Effect, Layer, Schema } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { UnknownToolError } from '@/app/http/errors';
import { invokeTool } from '@/app/mcp/tool-router';
import { CompositionService } from '@/app/studio-service';
import { EncryptedCredentialVault } from '@/features/connections/api/credential-vault';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { UserStorage } from '@/shared/api/r2-user-storage';
import { GenerationNotReadyError, MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import { AttachmentError, AttachmentTooLarge, BflError, ConnectionRequiredError, CredentialConfigurationError, NotFoundError, ResultUnavailableError, StudioFailureSchema } from '@/shared/model/errors';
import { requireGenerationRef } from '@/shared/model/identity';
import type { CredentialVault } from '@/shared/model/ports';

import { generationRef } from './helpers/addresses.ts';
import { ApplicationFixture, applicationLayer, completed, prepared } from './helpers/application.ts';
import { stubClient } from './helpers/http-client.ts';
import { imageFile, png } from './helpers/images.ts';

/**
 * Web Crypto services for a vault whose test never reaches encryption.
 */
const UNUSED_CRYPTO = Effect.runSync(
  Effect.gen(function* () {
    return { aead: yield* Aead.Aead, random: yield* SecureRandom.SecureRandom };
  }).pipe(Effect.provide(Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto)))),
);

layer(applicationLayer, { buildPerTest: true })('Typed Studio failures', (it) => {
  it.effect('identifies an invalid generation reference as validation failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireGenerationRef('../other', 'request')));
      assertInstanceOf(failure, ValidationError);
    });
  });

  it.effect('identifies an undersized image as validation failure', () => {
    return Effect.gen(function* () {
      const upload = ImageUpload.make({ data: png({ width: 128 }), mime: 'image/png', role: 'scene' });
      const failure = yield* Effect.flip(Effect.fromResult(upload));
      assertInstanceOf(failure, ValidationError);
    });
  });

  it.effect('identifies a missing draft as a resource lookup failure', () => {
    return Effect.gen(function* () {
      const app = yield* CompositionService;
      const failure = yield* Effect.flip(app.read('missing'));
      assertInstanceOf(failure, NotFoundError);
    });
  });

  it.effect('identifies missing composition images as a reference failure', () => {
    return Effect.gen(function* () {
      const app = yield* CompositionService;
      const draft = yield* app.create();
      const failure = yield* Effect.flip(app.generate(generationRef(draft.id, 'request')));
      assertInstanceOf(failure, MissingReferenceError);
    });
  });

  it.effect('identifies an unfinished generation as a state failure', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      const failure = yield* Effect.flip(app.result(ref));
      assertInstanceOf(failure, GenerationNotReadyError);
    });
  });

  it.effect('identifies a missing BFL connection before submission', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const credentials: CredentialVault = fixture.ports.credentials;
      vi.spyOn(credentials, 'get', 'get').mockReturnValue(Effect.succeed(null));
      const { app, ref } = yield* prepared;
      const failure = yield* Effect.flip(app.generate(ref));
      assertInstanceOf(failure, ConnectionRequiredError);
    });
  });

  it.effect('identifies a missing stored result separately from generation state', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      vi.spyOn(fixture.ports.results, 'head').mockReturnValue(Effect.succeed(null));
      const failure = yield* Effect.flip(app.result(ref));
      assertInstanceOf(failure, ResultUnavailableError);
    });
  });

  it.effect('identifies an invalid native file binding as an attachment failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new ChatImageSource(stubClient(vi.fn<typeof fetch>())).download({}));
      assertInstanceOf(failure, AttachmentError);
    });
  });

  it.effect('identifies a file host redirect as an attachment failure', () => {
    const source = new ChatImageSource(stubClient(vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 302 }))));

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(source.download(imageFile()));
      assertInstanceOf(failure, AttachmentError);
    });
  });

  it.effect('identifies a malformed BFL result URL as a provider failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new BflImageGenerator(stubClient(vi.fn<typeof fetch>())).download('invalid'));
      assertInstanceOf(failure, BflError);
    });
  });

  it.effect('identifies a missing encryption key as a configuration failure', () => {
    return Effect.gen(function* () {
      const vault = new EncryptedCredentialVault(new UserStorage(new MemoryBucket(), 'alice'), { crypto: UNUSED_CRYPTO, encryptionKey: Effect.succeedNone, userId: 'alice' });
      const failure = yield* Effect.flip(vault.key());
      assertInstanceOf(failure, CredentialConfigurationError);
    });
  });

  it.effect.each(['missing', 'toString', '__proto__'])('rejects the unregistered tool %s with a typed routing failure', (name) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(invokeTool(name));
      assertInstanceOf(failure, UnknownToolError);
    });
  });

  it.effect('retains a provider URL parsing cause for server-side diagnosis', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new BflImageGenerator(stubClient(vi.fn<typeof fetch>())).download('invalid'));
      assertInstanceOf(failure.cause, Cause.IllegalArgumentError);
    });
  });

  it('gives custom failures their class name in diagnostics', () => {
    strictEqual(NotFoundError.make({ message: 'missing' }).name, 'NotFoundError');
  });

  it('recognizes tagged application-owned failures', () => {
    assertTrue(AttachmentError.make({ message: 'test', reason: AttachmentTooLarge.make() }).pipe(Schema.is(StudioFailureSchema)));
  });
});
