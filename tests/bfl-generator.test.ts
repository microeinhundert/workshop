import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { ReplacementLayout } from '@/features/drafts/model/layout';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import type { GenerationImages } from '@/shared/model/ports';

import { run, value } from './helpers/effects.ts';
import { caption, layout } from './helpers/images.ts';

const storedBytes = (bytes: Uint8Array) => {
  return {
    asset: {
      readBytes: () => {
        return Effect.succeed(bytes);
      },
    },
  };
};

const redirectingFetch = () => {
  return vi.fn<typeof fetch>(async () => {
    return await Promise.resolve(
      new Response(null, {
        headers: { location: 'https://untrusted.example/steal' },
        status: 302,
      }),
    );
  });
};

const imageFetch = () => {
  return vi.fn<typeof fetch>(async () => {
    return await Promise.resolve(
      new Response(new Uint8Array([1]), {
        headers: { 'content-type': 'image/png' },
      }),
    );
  });
};

type FetchMock = ReturnType<typeof imageFetch>;

const firstInit = (fetch: FetchMock): RequestInit => {
  return fetch.mock.calls[0][1] ?? {};
};

const headerNames = (fetch: FetchMock) => {
  return Object.keys(firstInit(fetch).headers ?? {});
};

const submission = async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    return await Promise.resolve(
      Response.json({
        id: 'bfl-test',
        polling_url: 'https://api.bfl.ai/v1/get_result?id=bfl-test',
      }),
    );
  });
  const scene = new Uint8Array([1, 2, 3]);
  const person = new Uint8Array([4, 5, 6]);
  await run(
    new BflImageGenerator(fetch).submit(
      {
        // The provider encodes images in insertion order, so the scene must be inserted first.
        images: Object.fromEntries([
          ['scene', storedBytes(scene)],
          ['person', storedBytes(person)],
        ]) as unknown as GenerationImages,
        prompt: value(ReplacementLayout.make({ boxes: layout(), prompt: caption })).toPrompt(),
      },
      'test-key',
    ),
  );
  const [url, options] = fetch.mock.calls[0];
  return {
    options,
    payload: JSON.parse(options?.body as string),
    person,
    scene,
    url: (url as string | URL).toString(),
  };
};

describe('BFL request contract', () => {
  it('submits images to the FLUX 3 Image endpoint', async () => {
    expect((await submission()).url).toBe('https://api.bfl.ai/v1/flux-3-image');
  });

  it('requests 2k resolution', async () => {
    expect((await submission()).payload.resolution).toBe('2k');
  });

  it('requests automatic aspect ratio', async () => {
    expect((await submission()).payload.aspect_ratio).toBe('auto');
  });

  it('orders the scene before the identity reference', async () => {
    const { payload, person, scene } = await submission();
    expect(payload.images).toStrictEqual(
      [scene, person].map((bytes) => {
        return Buffer.from(bytes).toString('base64');
      }),
    );
  });

  it('uses manual redirects for paid submissions', async () => {
    expect((await submission()).options?.redirect).toBe('manual');
  });

  it('includes structured bounding-box rows in the prompt', async () => {
    const { payload } = await submission();
    expect(JSON.parse(payload.prompt.split('\n').at(-1))).toStrictEqual(layout());
  });

  it('describes the edit without preservation instructions', async () => {
    expect((await submission()).payload.prompt).not.toMatch(/preserv|unchanged|keep the rest/iu);
  });

  it('identifies the scene with the image 1 reference label', async () => {
    expect((await submission()).payload.prompt).toMatch(/<ref_image_0> \(image 1\)/u);
  });
});

describe('BFL download security', () => {
  it('rejects a credential-verification redirect', async () => {
    const fetch = redirectingFetch();
    await expect(run(new BflImageGenerator(fetch).verify('test-key'))).rejects.toThrow(/unexpected redirect/u);
  });

  it('does not send a second request after a credential redirect', async () => {
    const fetch = redirectingFetch();
    await expect(run(new BflImageGenerator(fetch).verify('test-key'))).rejects.toBeInstanceOf(Error);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not send the BFL key to the image download host', async () => {
    const fetch = imageFetch();
    await run(new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png'));
    expect(headerNames(fetch)).toStrictEqual([]);
  });

  it('uses manual redirects for image downloads', async () => {
    const fetch = imageFetch();
    await run(new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png'));
    expect(firstInit(fetch).redirect).toBe('manual');
  });
});
