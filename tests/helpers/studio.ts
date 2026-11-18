import { Effect } from 'effect';
import { vi } from 'vite-plus/test';

import worker, { createApplication, type Environment, type Overrides } from '@/app/worker';
import type { PreviewRenderer } from '@/features/results/model/ports';
import type { TimeSource } from '@/shared/model/ports';

import { MemoryBucket } from '../../scripts/lib/memory-bucket.ts';
import { caption, imageFile, layout, png } from './images.ts';

/** Controllable clock for polling tests; sleeping advances or awaits test-owned time. */
export interface PollingClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

export interface StudioOptions {
  pollingClock?: PollingClock;
  previewRenderer?: PreviewRenderer;
  result?: Uint8Array<ArrayBuffer>;
}

export interface RequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  method?: string;
  requestOrigin?: string;
  user?: string | null;
}

/** One outbound network call captured by the fetch stub. */
export interface CapturedRequest {
  init: RequestInit | undefined;
  url: string;
}

export interface ToolResponse {
  body: unknown;
  status: number;
}

export const origin = 'https://test.example';
export const testKey = 'bfl-test-private-key';

const BFL_CREDITS_URL = 'https://api.bfl.ai/v1/credits';
const BFL_SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';
const BFL_POLL_URL = 'https://api.bfl.ai/v1/get_result?id=bfl-test';
const BFL_RESULT_URL = 'https://delivery.bfl.ai/test.png';
const DEFAULT_USER = 'alice';
const ENCRYPTION_KEY = 'ab'.repeat(32);

function urlOf(input: RequestInfo | URL): string {
  if (input instanceof Request) {
    return input.url;
  }
  return String(input);
}

function contentHeaders(body: unknown): Record<string, string> {
  if (body instanceof FormData) {
    return {};
  }
  return { 'content-type': body instanceof URLSearchParams ? 'application/x-www-form-urlencoded;charset=UTF-8' : 'application/json' };
}

function encodeBody(body: unknown): BodyInit | undefined {
  if (body === undefined) {
    return undefined;
  }
  if (body instanceof URLSearchParams || body instanceof FormData) {
    return body;
  }
  return JSON.stringify(body);
}

function pollingTime(clock: PollingClock): TimeSource {
  return {
    millis: Effect.sync(() => {
      return clock.now();
    }),
    sleep: (ms) => {
      return Effect.promise(async () => {
        await clock.sleep(ms);
      });
    },
    timestamp: Effect.sync(() => {
      return new Date().toISOString();
    }),
  };
}

/** Each test owns its storage, provider state and automatically restored mocks. */
export function studio(options: StudioOptions = {}) {
  const bucket = new MemoryBucket();
  const environment: Environment = { BUCKET: bucket.asR2Bucket(), CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY };
  const overrides: Overrides = {
    ...(options.pollingClock === undefined ? {} : { time: pollingTime(options.pollingClock) }),
    ...(options.previewRenderer === undefined ? {} : { previewRenderer: options.previewRenderer }),
  };
  const handler =
    Object.keys(overrides).length > 0
      ? createApplication(environment, overrides)
      : async (request: Request) => {
          return await worker.fetch(request, environment);
        };
  const images = {
    accessory: png({ color: 192 }),
    outfit: png({ color: 64 }),
    person: png({ color: 144, height: 512 }),
    scene: png(),
  };
  const state = {
    ready: false,
    result: options.result ?? png({ color: 32, width: 640 }),
  };
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = urlOf(input);
    const role = (Object.keys(images) as (keyof typeof images)[]).find((name) => {
      return url === imageFile(name).download_url;
    });
    if (role !== undefined) {
      return new Response(images[role]);
    }
    switch (url) {
      case BFL_CREDITS_URL: {
        return Response.json({ credits: 100 });
      }
      case BFL_SUBMIT_URL: {
        return Response.json({ id: 'bfl-test', polling_url: BFL_POLL_URL });
      }
      case BFL_POLL_URL: {
        return Response.json(state.ready ? { result: { sample: BFL_RESULT_URL }, status: 'Ready' } : { status: 'Pending' });
      }
      case BFL_RESULT_URL: {
        return new Response(state.result, { headers: { 'content-type': 'image/png' } });
      }
      default: {
        throw new Error(`Unexpected test network request: ${url}`);
      }
    }
  });

  function requests(suffix: string): CapturedRequest[] {
    return fetch.mock.calls
      .map(([input, init]) => {
        return { init, url: urlOf(input) };
      })
      .filter((call) => {
        return call.url.includes(suffix);
      });
  }

  async function request(path: string, { body, headers: extraHeaders = {}, method = 'POST', requestOrigin = origin, user = DEFAULT_USER }: RequestOptions = {}): Promise<Response> {
    const headers: Record<string, string> = { ...contentHeaders(body), origin: requestOrigin, ...extraHeaders };
    if (user !== null) {
      headers['oai-authenticated-user-id'] = user;
    }
    const encoded = encodeBody(body);
    return await handler(new Request(origin + path, { headers, method, ...(encoded === undefined ? {} : { body: encoded }) }));
  }

  async function api(name: string, args: Record<string, unknown> = {}, user = DEFAULT_USER): Promise<ToolResponse> {
    const response = await request('/api/tool', { body: { arguments: args, name }, user });
    return { body: (await response.json()) as unknown, status: response.status };
  }

  /** Calls a tool that must succeed; the fixture fails loudly when setup is wrong. */
  async function tool<A = any>(name: string, args: Record<string, unknown> = {}, user = DEFAULT_USER): Promise<A> {
    const response = await api(name, args, user);
    if (response.status !== 200) {
      throw new Error(`Fixture setup failed: ${JSON.stringify(response)}`);
    }
    return response.body as A;
  }

  async function rpc<A = any>(method: string, params: Record<string, unknown> = {}, user = DEFAULT_USER): Promise<A> {
    const response = await request('/mcp', { body: { id: 1, jsonrpc: '2.0', method, params }, user });
    return (await response.json()) as A;
  }

  async function call<A = any>(name: string, args: Record<string, unknown> = {}, user = DEFAULT_USER): Promise<A> {
    const response = await rpc<{ result: A }>('tools/call', { arguments: args, name }, user);
    return response.result;
  }

  async function connect(): Promise<void> {
    const response = await request('/api/connect', { body: { key: testKey } });
    if (!response.ok) {
      throw new Error('Could not configure fixture credentials');
    }
  }

  async function attach<A = any>(id: string, role: string): Promise<A> {
    return await tool<A>('compose_attach_image', { draft_id: id, file: imageFile(role), role });
  }

  async function attachReference<A = any>(id: string, key = 'outfit', purpose = 'Use the clothing cut and fabric', fileRole = 'outfit'): Promise<A> {
    return await tool<A>('compose_attach_image', { draft_id: id, file: imageFile(fileRole), purpose, reference_key: key, role: 'reference' });
  }

  async function draftWithImages<A = any>(): Promise<A> {
    const draft = await tool<{ id: string }>('compose_create');
    await attach(draft.id, 'scene');
    return await attach<A>(draft.id, 'person');
  }

  async function prepared() {
    await connect();
    const draft = await draftWithImages<{ id: string } & Record<string, any>>();
    await tool('compose_update', { boxes: layout(), draft_id: draft.id, prompt: caption });
    return { draft, ref: { draft_id: draft.id, request_id: 'request-1' } };
  }

  async function submitted() {
    const setup = await prepared();
    await tool('compose_generate', setup.ref);
    return setup;
  }

  async function completed() {
    const setup = await submitted();
    state.ready = true;
    await tool('compose_poll', setup.ref);
    return setup;
  }

  return { api, attach, attachReference, bucket, call, completed, connect, draftWithImages, fetch, images, prepared, request, requests, rpc, state, submitted, tool };
}
