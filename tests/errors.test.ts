import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Effect, Layer, Schema } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { expect, vi } from 'vite-plus/test';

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
import { application } from './helpers/application.ts';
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

describe('Typed Studio failures', () => {
  it.effect('identifies an invalid generation reference as validation failure', () => {
    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(Effect.fromResult(requireGenerationRef('../other', 'request'))), ValidationError);
    });
  });

  it.effect('identifies an undersized image as validation failure', () => {
    return Effect.gen(function* () {
      const upload = ImageUpload.make({ data: png({ width: 128 }), mime: 'image/png', role: 'scene' });
      assertInstanceOf(yield* Effect.flip(Effect.fromResult(upload)), ValidationError);
    });
  });

  it.effect('identifies a missing draft as a resource lookup failure', () => {
    return Effect.gen(function* () {
      const app = yield* application().studio;
      assertInstanceOf(yield* Effect.flip(app.read('missing')), NotFoundError);
    });
  });

  it.effect('identifies missing composition images as a reference failure', () => {
    return Effect.gen(function* () {
      const app = yield* application().studio;
      const draft = yield* app.create();
      assertInstanceOf(yield* Effect.flip(app.generate(generationRef(draft.id, 'request'))), MissingReferenceError);
    });
  });

  it.effect('identifies an unfinished generation as a state failure', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* application().prepared;
      yield* app.generate(ref);
      assertInstanceOf(yield* Effect.flip(app.result(ref)), GenerationNotReadyError);
    });
  });

  it.effect('identifies a missing BFL connection before submission', () => {
    const fixture = application();
    const credentials: CredentialVault = fixture.ports.credentials;
    vi.spyOn(credentials, 'get', 'get').mockReturnValue(Effect.succeed(null));

    return Effect.gen(function* () {
      const { app, ref } = yield* fixture.prepared;
      assertInstanceOf(yield* Effect.flip(app.generate(ref)), ConnectionRequiredError);
    });
  });

  it.effect('identifies a missing stored result separately from generation state', () => {
    const fixture = application();

    return Effect.gen(function* () {
      const { app, ref } = yield* fixture.completed;
      vi.spyOn(fixture.ports.results, 'head').mockReturnValue(Effect.succeed(null));
      assertInstanceOf(yield* Effect.flip(app.result(ref)), ResultUnavailableError);
    });
  });

  it.effect('identifies an invalid native file binding as an attachment failure', () => {
    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(new ChatImageSource(stubClient(vi.fn<typeof fetch>())).download({})), AttachmentError);
    });
  });

  it.effect('identifies a file host redirect as an attachment failure', () => {
    const source = new ChatImageSource(stubClient(vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 302 }))));

    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(source.download(imageFile())), AttachmentError);
    });
  });

  it.effect('identifies a malformed BFL result URL as a provider failure', () => {
    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(new BflImageGenerator(stubClient(vi.fn<typeof fetch>())).download('invalid')), BflError);
    });
  });

  it.effect('identifies a missing encryption key as a configuration failure', () => {
    return Effect.gen(function* () {
      const vault = new EncryptedCredentialVault(new UserStorage(new MemoryBucket(), 'alice'), { crypto: UNUSED_CRYPTO, userId: 'alice' });
      assertInstanceOf(yield* Effect.flip(vault.key()), CredentialConfigurationError);
    });
  });

  it.effect.each(['missing', 'toString', '__proto__'])('rejects the unregistered tool %s with a typed routing failure', (name) => {
    return Effect.gen(function* () {
      const fixture = application();
      const studio = yield* fixture.studio;
      const invocation = invokeTool(name).pipe(Effect.provideService(CompositionService, studio), Effect.provideContext(fixture.user));
      assertInstanceOf(yield* Effect.flip(invocation), UnknownToolError);
    });
  });

  it.effect('retains a provider URL parsing cause for server-side diagnosis', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new BflImageGenerator(stubClient(vi.fn<typeof fetch>())).download('invalid'));
      assertInstanceOf(failure.cause, TypeError);
    });
  });

  it('gives custom failures their class name in diagnostics', () => {
    expect(new NotFoundError({ message: 'missing' }).name).toBe('NotFoundError');
  });

  it('recognizes tagged application-owned failures', () => {
    expect(Schema.is(StudioFailureSchema)(new AttachmentError({ message: 'test', reason: new AttachmentTooLarge() }))).toBe(true);
  });
});
