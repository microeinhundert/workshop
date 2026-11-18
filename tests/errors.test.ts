import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { UnknownToolError } from '@/app/http/errors';
import { invokeTool } from '@/app/mcp/tool-router';
import { EncryptedCredentialVault } from '@/features/connections/api/credential-vault';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { isStudioFailure } from '@/shared/lib/effects';
import { GenerationNotReadyError, MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import { AttachmentError, BflError, ConnectionRequiredError, CredentialConfigurationError, NotFoundError, ResultUnavailableError } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';

import { application } from './helpers/application.ts';
import { run } from './helpers/effects.ts';
import { imageFile, png } from './helpers/images.ts';

describe('Typed Studio failures', () => {
  it('identifies an invalid generation reference as validation failure', () => {
    expect(GenerationRef.make('../other', 'request')).toMatchObject({ failure: expect.any(ValidationError) });
  });

  it('identifies an undersized image as validation failure', () => {
    expect(
      ImageUpload.make({
        data: png({ width: 128 }),
        mime: 'image/png',
        role: 'scene',
      }),
    ).toMatchObject({ failure: expect.any(ValidationError) });
  });

  it('identifies a missing draft as a resource lookup failure', async () => {
    await expect(application().app.read('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('identifies missing composition images as a reference failure', async () => {
    const { app } = application();
    const draft = await app.create();
    await expect(app.generate(new GenerationRef(draft.id, 'request'))).rejects.toBeInstanceOf(MissingReferenceError);
  });

  it('identifies an unfinished generation as a state failure', async () => {
    const fixture = application();
    const { ref } = await fixture.prepared();
    await fixture.app.generate(ref);
    await expect(fixture.app.result(ref)).rejects.toBeInstanceOf(GenerationNotReadyError);
  });

  it('identifies a missing BFL connection before submission', async () => {
    const fixture = application();
    const { ref } = await fixture.prepared();
    vi.spyOn(fixture.ports.credentials, 'get').mockReturnValue(Effect.succeed(null) as never);
    await expect(fixture.app.generate(ref)).rejects.toBeInstanceOf(ConnectionRequiredError);
  });

  it('identifies a missing stored result separately from generation state', async () => {
    const fixture = application();
    const { ref } = await fixture.completed();
    vi.spyOn(fixture.ports.results, 'head').mockReturnValue(Effect.succeed(null));
    await expect(fixture.app.result(ref)).rejects.toBeInstanceOf(ResultUnavailableError);
  });

  it('identifies an invalid native file binding as an attachment failure', async () => {
    await expect(run(new ChatImageSource(vi.fn<typeof fetch>()).download({}))).rejects.toBeInstanceOf(AttachmentError);
  });

  it('identifies a file host redirect as an attachment failure', async () => {
    const source = new ChatImageSource(
      vi.fn<typeof fetch>(async () => {
        return await Promise.resolve(new Response(null, { status: 302 }));
      }),
    );
    await expect(run(source.download(imageFile()))).rejects.toBeInstanceOf(AttachmentError);
  });

  it('identifies a malformed BFL result URL as a provider failure', async () => {
    await expect(run(new BflImageGenerator(vi.fn<typeof fetch>()).download('invalid'))).rejects.toBeInstanceOf(BflError);
  });

  it('identifies a missing encryption key as a configuration failure', async () => {
    await expect(run(new EncryptedCredentialVault({} as never, {} as never).key())).rejects.toBeInstanceOf(CredentialConfigurationError);
  });

  it.each(['missing', 'toString', '__proto__'])('rejects the unregistered tool %s with a typed routing failure', async (name) => {
    await expect(run(invokeTool(name) as unknown as Effect.Effect<unknown, Error>)).rejects.toBeInstanceOf(UnknownToolError);
  });

  it('retains a provider URL parsing cause for server-side diagnosis', async () => {
    await expect(run(new BflImageGenerator(vi.fn<typeof fetch>()).download('invalid'))).rejects.toMatchObject({ cause: expect.any(TypeError) });
  });

  it('gives custom failures their class name in diagnostics', () => {
    expect(new NotFoundError('missing').name).toBe('NotFoundError');
  });

  it('recognizes tagged application-owned failures', () => {
    expect(isStudioFailure(new AttachmentError('ATTACHMENT_TEST', 'test'))).toBe(true);
  });
});
