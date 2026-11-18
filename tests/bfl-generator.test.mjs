import { Effect } from 'effect';
import { run, value } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BflImageGenerator } from '../worker/adapters/outbound/bfl-generator.ts';
import { ReplacementLayout } from '../worker/domain/layout.ts';
import { caption, layout } from './helpers/images.mjs';

async function submission(t) {
  const fetch = t.mock.fn(async () =>
    Response.json({
      id: 'bfl-test',
      polling_url: 'https://api.bfl.ai/v1/get_result?id=bfl-test',
    }),
  );
  const scene = new Uint8Array([1, 2, 3]),
    person = new Uint8Array([4, 5, 6]);
  await run(
    new BflImageGenerator(fetch).submit(
      {
        prompt: value(
          ReplacementLayout.make({ prompt: caption, boxes: layout() }),
        ).toPrompt(),
        images: {
          scene: { asset: { readBytes: () => Effect.succeed(scene) } },
          person: { asset: { readBytes: () => Effect.succeed(person) } },
        },
      },
      'test-key',
    ),
  );
  const [url, options] = fetch.mock.calls[0].arguments;
  return {
    url: String(url),
    options,
    payload: JSON.parse(options.body),
    scene,
    person,
  };
}

describe('BFL request contract', () => {
  it('submits images to the FLUX 3 Image endpoint', async (t) => {
    assert.equal((await submission(t)).url, 'https://api.bfl.ai/v1/flux-3-image');
  });

  it('requests 2k resolution', async (t) => {
    assert.equal((await submission(t)).payload.resolution, '2k');
  });

  it('requests automatic aspect ratio', async (t) => {
    assert.equal((await submission(t)).payload.aspect_ratio, 'auto');
  });

  it('orders the scene before the identity reference', async (t) => {
    const { payload, scene, person } = await submission(t);
    assert.deepEqual(
      payload.images,
      [scene, person].map((bytes) => Buffer.from(bytes).toString('base64')),
    );
  });

  it('uses manual redirects for paid submissions', async (t) => {
    assert.equal((await submission(t)).options.redirect, 'manual');
  });

  it('includes structured bounding-box rows in the prompt', async (t) => {
    const { payload } = await submission(t);
    assert.deepEqual(JSON.parse(payload.prompt.split('\n').at(-1)), layout());
  });

  it('describes the edit without preservation instructions', async (t) => {
    assert.doesNotMatch(
      (await submission(t)).payload.prompt,
      /preserv|unchanged|keep the rest/i,
    );
  });

  it('identifies the scene with the image 1 reference label', async (t) => {
    assert.match((await submission(t)).payload.prompt, /<ref_image_0> \(image 1\)/);
  });
});

describe('BFL download security', () => {
  it('rejects a credential-verification redirect', async (t) => {
    const fetch = t.mock.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://untrusted.example/steal' },
        }),
    );
    await assert.rejects(
      run(new BflImageGenerator(fetch).verify('test-key')),
      /unexpected redirect/,
    );
  });

  it('does not send a second request after a credential redirect', async (t) => {
    const fetch = t.mock.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://untrusted.example/steal' },
        }),
    );
    await assert.rejects(run(new BflImageGenerator(fetch).verify('test-key')));
    assert.equal(fetch.mock.callCount(), 1);
  });

  it('does not send the BFL key to the image download host', async (t) => {
    const fetch = t.mock.fn(
      async () =>
        new Response(new Uint8Array([1]), {
          headers: { 'content-type': 'image/png' },
        }),
    );
    await run(
      new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png'),
    );
    assert.deepEqual(Object.keys(fetch.mock.calls[0].arguments[1].headers || {}), []);
  });

  it('uses manual redirects for image downloads', async (t) => {
    const fetch = t.mock.fn(
      async () =>
        new Response(new Uint8Array([1]), {
          headers: { 'content-type': 'image/png' },
        }),
    );
    await run(
      new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png'),
    );
    assert.equal(fetch.mock.calls[0].arguments[1].redirect, 'manual');
  });
});
