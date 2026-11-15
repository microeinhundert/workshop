import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GenerationRef } from '../worker/domain/identity.js';
import { ImageUpload } from '../worker/domain/image.js';
import {
  ValidationError,
  MissingReferenceError,
  GenerationNotReadyError,
  StudioError,
} from '../worker/domain/errors.js';
import {
  NotFoundError,
  ConnectionRequiredError,
  ResultUnavailableError,
} from '../worker/application/errors.js';
import {
  AttachmentError,
  BflError,
  CredentialConfigurationError,
} from '../worker/adapters/outbound/errors.js';
import { UnknownToolError } from '../worker/adapters/inbound/errors.js';
import { ChatImageSource } from '../worker/adapters/outbound/chat-image-source.js';
import { BflImageGenerator } from '../worker/adapters/outbound/bfl-generator.js';
import { EncryptedCredentialVault } from '../worker/adapters/outbound/credential-vault.js';
import { invokeTool } from '../worker/adapters/inbound/tool-router.js';
import { application } from './helpers/application.mjs';
import { imageFile, png } from './helpers/images.mjs';

describe('Typed Studio failures', () => {
  it('identifies an invalid generation reference as validation failure', () => {
    assert.throws(() => new GenerationRef('../other', 'request'), ValidationError);
  });

  it('identifies an undersized image as validation failure', () => {
    assert.throws(
      () =>
        new ImageUpload({
          role: 'scene',
          mime: 'image/png',
          data: png({ width: 128 }),
        }),
      ValidationError,
    );
  });

  it('identifies a missing draft as a resource lookup failure', async (t) => {
    await assert.rejects(application(t).app.read('missing'), NotFoundError);
  });

  it('identifies missing composition images as a reference failure', async (t) => {
    const { app } = application(t);
    const draft = await app.create();
    await assert.rejects(
      app.generate(new GenerationRef(draft.id, 'request')),
      MissingReferenceError,
    );
  });

  it('identifies an unfinished generation as a state failure', async (t) => {
    const f = application(t);
    const { ref } = await f.prepared();
    await f.app.generate(ref);
    await assert.rejects(f.app.result(ref), GenerationNotReadyError);
  });

  it('identifies a missing BFL connection before submission', async (t) => {
    const f = application(t);
    const { ref } = await f.prepared();
    t.mock.method(f.app.ports.credentials, 'get', async () => null);
    await assert.rejects(f.app.generate(ref), ConnectionRequiredError);
  });

  it('identifies a missing stored result separately from generation state', async (t) => {
    const f = application(t);
    const { ref } = await f.completed();
    t.mock.method(f.app.ports.results, 'head', async () => null);
    await assert.rejects(f.app.result(ref), ResultUnavailableError);
  });

  it('identifies an invalid native file binding as an attachment failure', async (t) => {
    await assert.rejects(
      new ChatImageSource(t.mock.fn()).download({}),
      AttachmentError,
    );
  });

  it('identifies a file host redirect as an attachment failure', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(async () => new Response(null, { status: 302 })),
    );
    await assert.rejects(source.download(imageFile()), AttachmentError);
  });

  it('identifies a malformed BFL result URL as a provider failure', async (t) => {
    await assert.rejects(
      new BflImageGenerator(t.mock.fn()).download('invalid'),
      BflError,
    );
  });

  it('identifies a missing encryption key as a configuration failure', async () => {
    await assert.rejects(
      new EncryptedCredentialVault({}, {}).key(),
      CredentialConfigurationError,
    );
  });

  for (const name of ['missing', 'toString', '__proto__']) {
    it(`rejects the unregistered tool ${name} with a typed routing failure`, async () => {
      await assert.rejects(invokeTool({}, name), UnknownToolError);
    });
  }

  it('retains a provider URL parsing cause for server-side diagnosis', async (t) => {
    await assert.rejects(
      new BflImageGenerator(t.mock.fn()).download('invalid'),
      (error) => error.cause instanceof TypeError,
    );
  });

  it('gives custom failures their class name in diagnostics', () => {
    assert.equal(new NotFoundError('missing').name, 'NotFoundError');
  });

  it('supports one base type for application-owned failures', () => {
    assert.ok(new AttachmentError('ATTACHMENT_TEST', 'test') instanceof StudioError);
  });
});
