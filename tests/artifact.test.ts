import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import type worker from '@/app/worker';

import { ORIGIN, OWNER } from './helpers/addresses.ts';

/**
 * Response facts of one compiled browser module.
 */
interface BrowserModule {
  contentType: null | string;
  status: number;
  url: string;
}

/**
 * Browser entry modules every Studio page loads.
 */
const ENTRY_MODULES = [`${ORIGIN}/assets/boot.js`, `${ORIGIN}/assets/studio.js`];

/**
 * Relative static import inside a compiled browser module.
 */
const RELATIVE_MODULE_IMPORT = /\bfrom\s*["'](?<specifier>\.\/[^"']+)["']/gu;

/**
 * Loads the generated bundle itself, never the source the alias points at.
 */
const builtWorker = async () => {
  const bundle = (await import(new URL('../worker/index.js', import.meta.url).href)) as { default: typeof worker };

  return bundle.default;
};

/**
 * Fetches a URL from the built Worker over fresh in-memory storage.
 */
const fetchBuilt = async (request: Request) => {
  return await (await builtWorker()).fetch(request, { BUCKET: new MemoryBucket().asR2Bucket() });
};

/**
 * Follows relative browser module imports from the entry modules, recording each response.
 */
const crawlBrowserModules = async () => {
  const pending = [...ENTRY_MODULES];
  const visited = new Map<string, BrowserModule>();

  while (pending.length > 0) {
    const url = pending.pop() ?? '';

    if (visited.has(url)) {
      continue;
    }

    const response = await fetchBuilt(new Request(url));
    visited.set(url, { contentType: response.headers.get('content-type'), status: response.status, url });

    for (const match of (await response.text()).matchAll(RELATIVE_MODULE_IMPORT)) {
      pending.push(new URL(match.groups?.specifier ?? '', url).href);
    }
  }

  return [...visited.values()];
};

/**
 * Whether a crawled module failed to load as JavaScript.
 */
const isUnavailable = (module: BrowserModule) => {
  return module.status !== 200 || !/javascript/u.test(module.contentType ?? '');
};

describe('Deployment artifact', () => {
  it('contains a valid hosting manifest', async () => {
    const manifest = await readFile(new URL('../dist/.openai/hosting.json', import.meta.url), 'utf8');
    expect(() => {
      return JSON.parse(manifest);
    }).not.toThrow();
  });

  it('exports a Worker fetch handler as an ES module', async () => {
    const source = await readFile(new URL('../dist/server/index.js', import.meta.url), 'utf8');
    const deployed = (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)) as { default?: { fetch?: unknown } };
    expect(deployed.default?.fetch).toBeTypeOf('function');
  });
});

describe('Compiled Studio pages', () => {
  it.each(['/connect', '/generations'])('renders the Remix page and compiled asset link for %s', async (path) => {
    const response = await fetchBuilt(new Request(ORIGIN + path, { headers: { 'oai-authenticated-user-id': OWNER } }));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toMatch(/^<!DOCTYPE html>/iu);
    expect(html).toMatch(/<style nonce=/u);
    expect(html).toMatch(/src="\/assets\/boot\.js\?v=/u);
    expect(html).not.toMatch(/__PAGE_(?:SCRIPT|STYLES)__/u);
  });
});

describe('Compiled browser modules', () => {
  it('serves every compiled browser module dependency', async () => {
    const modules = await crawlBrowserModules();
    expect(
      modules.map((module) => {
        return module.url;
      }),
    ).toStrictEqual(expect.arrayContaining(ENTRY_MODULES));
    expect(modules.filter(isUnavailable)).toStrictEqual([]);
  });
});
