import { Array, Effect, Option, Record, Schema, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import worker, { createApplication, type Environment, type Overrides } from '@/app/worker';
import type { PreviewRenderer } from '@/features/results/model/ports';
import type { TimeSource } from '@/shared/model/ports';

import { ORIGIN, OWNER, type WireRef } from './addresses.ts';
import { CAPTION, imageFile, layout, png } from './images.ts';
import { acceptedSubmission, BFL_CREDITS_URL, BFL_POLL_URL, BFL_RESULT_URL, BFL_SUBMIT_URL, imageResponse, pendingStatus, readyStatus } from './provider.ts';

/**
 * Controllable clock for polling tests; sleeping advances or awaits test-owned time.
 */
export interface PollingClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

/**
 * Per-test replacements for the fixture's defaults.
 */
export interface StudioOptions {
  pollingClock?: PollingClock;
  previewRenderer?: PreviewRenderer;
  result?: Uint8Array<ArrayBuffer>;
}

/**
 * Value a test sends as JSON; like `JSON.stringify`, encoding drops object members that are undefined.
 */
export type WireValue = boolean | null | number | readonly WireValue[] | string | undefined | WireArguments;

/**
 * JSON arguments of a tool call or JSON-RPC message.
 */
export interface WireArguments {
  readonly [key: string]: WireValue;
}

/**
 * Body of a fixture request: a native form, or any JSON value.
 */
export type RequestBody = FormData | URLSearchParams | WireValue;

/**
 * How a fixture request is sent.
 */
export interface RequestOptions {
  body?: RequestBody;
  headers?: Record.ReadonlyRecord<string, string>;
  method?: string;
  requestOrigin?: string;
  user?: null | string;
}

/**
 * One outbound network call captured by the fetch stub.
 */
export interface CapturedRequest {
  init: RequestInit | undefined;
  url: string;
}

/**
 * Status and parsed body of a JSON tool call.
 */
export interface ToolResponse {
  body: any;
  status: number;
}

/**
 * The Studio fixture one test owns.
 */
export type Studio = ReturnType<typeof studio>;

/**
 * BFL key the fixture connects with.
 */
export const TEST_KEY = 'bfl-test-private-key';

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = 'ab'.repeat(32);

/**
 * Encodes a test value as JSON text, dropping undefined members as `JSON.stringify` does.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

/**
 * Parses a captured JSON request body, which must be text.
 */
const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

/**
 * Text of a captured request body; the provider client sends JSON as UTF-8 bytes.
 */
const bodyText = (body: BodyInit | null | undefined) => {
  if (body instanceof Uint8Array) {
    return new TextDecoder().decode(body);
  }

  return body;
};

/**
 * Content type matching a request body's encoding; multipart forms set their own boundary type.
 */
const contentType = (body: RequestBody): Option.Option<string> => {
  if (body instanceof FormData) {
    return Option.none();
  }

  if (body instanceof URLSearchParams) {
    return Option.some('application/x-www-form-urlencoded;charset=UTF-8');
  }

  return Option.some('application/json');
};

/**
 * Encodes a request body; forms pass through and everything else is sent as JSON.
 */
const encodeBody = (body: RequestBody): BodyInit => {
  if (body instanceof URLSearchParams || body instanceof FormData) {
    return body;
  }

  return encodeJson(body);
};

/**
 * Headers of a fixture request: content type, origin, extra headers and the signed-in user, later entries winning.
 */
const requestHeaders = (body: RequestBody | undefined, requestOrigin: string, extraHeaders: Record.ReadonlyRecord<string, string>, user: null | string) => {
  const headers = new Headers();

  if (body !== undefined) {
    Option.map(contentType(body), (type) => {
      headers.set('content-type', type);
    });
  }

  headers.set('origin', requestOrigin);

  for (const [name, value] of Record.toEntries(extraHeaders)) {
    headers.set(name, value);
  }

  if (user !== null) {
    headers.set('oai-authenticated-user-id', user);
  }

  return headers;
};

/**
 * Time port driven by a test-owned polling clock.
 */
const pollingTime = (clock: PollingClock): TimeSource => {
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
};

/**
 * Port overrides for the options a test set.
 */
const createOverrides = (options: StudioOptions): Overrides => {
  const overrides: Overrides = {};

  if (options.pollingClock !== undefined) {
    overrides.time = pollingTime(options.pollingClock);
  }

  if (options.previewRenderer !== undefined) {
    overrides.previewRenderer = options.previewRenderer;
  }

  return overrides;
};

/**
 * The deployed Worker handler, or an application with the requested port overrides.
 */
const createHandler = (environment: Environment, options: StudioOptions) => {
  if (options.pollingClock !== undefined || options.previewRenderer !== undefined) {
    return createApplication(environment, createOverrides(options));
  }

  return async (incoming: Request) => {
    return await worker.fetch(incoming, environment);
  };
};

/**
 * Silences the Worker's structured logs while keeping them inspectable through `vi.spyOn(console, level)`.
 */
const silenceConsole = () => {
  for (const level of ['info', 'warn'] as const) {
    vi.spyOn(console, level).mockReturnValue(undefined);
  }
};

/**
 * File roles the fixture serves chat attachments for.
 */
const ATTACHMENT_ROLES = ['accessory', 'outfit', 'person', 'scene'] as const;

/**
 * Fixture file role whose chat attachment URL was requested, if any.
 */
const attachmentRole = (url: string) => {
  return Array.findFirst(ATTACHMENT_ROLES, (role) => {
    return imageFile(role).download_url === url;
  });
};

/**
 * Chat attachment bytes served for each fixture file role.
 */
const attachmentImages = () => {
  return {
    accessory: png({ color: 192 }),
    outfit: png({ color: 64 }),
    person: png({ color: 144, height: 512 }),
    scene: png(),
  };
};

/**
 * Each test owns its storage, provider state and automatically restored mocks.
 */
export const studio = (options: StudioOptions = {}) => {
  const bucket = new MemoryBucket();
  const handler = createHandler({ BUCKET: bucket.asR2Bucket(), CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY }, options);
  const images = attachmentImages();
  const state = { ready: false, result: options.result ?? png({ color: 32, width: 640 }) };

  /**
   * Answers BFL traffic from the fixture's provider state.
   */
  const providerResponse = (url: string): Response => {
    switch (url) {
      case BFL_CREDITS_URL: {
        return Response.json({ credits: 100 });
      }

      case BFL_POLL_URL: {
        if (!state.ready) {
          return pendingStatus();
        }

        return readyStatus();
      }

      case BFL_RESULT_URL: {
        return imageResponse(state.result);
      }

      case BFL_SUBMIT_URL: {
        return acceptedSubmission();
      }

      default: {
        throw new Error(`Unexpected test network request: ${url}`);
      }
    }
  };

  /**
   * Serves chat attachments by file URL and answers everything else as the BFL provider.
   */
  const serve = async (input: RequestInfo | URL) => {
    const { url } = new Request(input);
    const role = attachmentRole(url);

    if (Option.isNone(role)) {
      return await Promise.resolve(providerResponse(url));
    }

    return new Response(images[role.value]);
  };

  silenceConsole();
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(serve);

  /**
   * Base64 of a fixture attachment, as BFL submissions and draft reads carry it.
   */
  const encodedImage = (role: keyof typeof images) => {
    return Base64.encode(images[role]);
  };

  /**
   * Outbound calls whose URL contains the given fragment.
   */
  const requests = (fragment: string): CapturedRequest[] => {
    const captured = Array.map(fetch.mock.calls, ([input, init]): CapturedRequest => {
      return { init, url: new Request(input).url };
    });

    return Array.filter(captured, (call) => {
      return String.includes(fragment)(call.url);
    });
  };

  /**
   * Parsed bodies of every paid BFL submission, oldest first.
   */
  const submissions = (): any[] => {
    return Array.map(requests(BFL_SUBMIT_URL), (captured) => {
      return decodeJson(bodyText(captured.init?.body));
    });
  };

  /**
   * Sends a request to the Studio as a signed-in user from the Studio origin.
   */
  const request = async (path: string, { body, headers: extraHeaders = {}, method = 'POST', requestOrigin = ORIGIN, user = OWNER }: RequestOptions = {}): Promise<Response> => {
    const headers = requestHeaders(body, requestOrigin, extraHeaders, user);

    if (body === undefined) {
      return await handler(new Request(ORIGIN + path, { headers, method }));
    }

    return await handler(new Request(ORIGIN + path, { body: encodeBody(body), headers, method }));
  };

  /**
   * Opens a Studio page or file with GET.
   */
  const get = async (path: string, pageOptions: Omit<RequestOptions, 'body' | 'method'> = {}) => {
    return await request(path, { ...pageOptions, method: 'GET' });
  };

  /**
   * Calls a JSON tool and returns its status and body, whatever the outcome.
   */
  const api = async (name: string, args: WireArguments = {}, user: null | string = OWNER): Promise<ToolResponse> => {
    const response = await request('/api/tool', { body: { arguments: args, name }, user });

    return { body: await response.json(), status: response.status };
  };

  /**
   * Calls a tool that must succeed; the fixture fails loudly when setup is wrong.
   */
  const tool = async (name: string, args: WireArguments = {}, user = OWNER): Promise<any> => {
    const response = await api(name, args, user);

    if (response.status !== 200) {
      throw new Error(`Fixture setup failed: ${response.status} ${encodeJson(response.body)}`);
    }

    return response.body;
  };

  /**
   * Sends one JSON-RPC message to the MCP endpoint.
   */
  const rpc = async (method: string, params: WireArguments = {}, user: null | string = OWNER): Promise<any> => {
    const response = await request('/mcp', { body: { id: 1, jsonrpc: '2.0', method, params }, user });

    return await response.json();
  };

  /**
   * Calls a tool through MCP and returns its result.
   */
  const call = async (name: string, args: WireArguments = {}, user: null | string = OWNER): Promise<any> => {
    const response = await rpc('tools/call', { arguments: args, name }, user);

    return response.result;
  };

  /**
   * Saves the fixture's BFL key for the signed-in user.
   */
  const connect = async (): Promise<void> => {
    const response = await request('/api/connect', { body: { key: TEST_KEY } });

    if (!response.ok) {
      throw new Error('Could not configure fixture credentials');
    }
  };

  /**
   * Attaches the fixture image of a role to a draft.
   */
  const attach = async (id: string, role: string): Promise<any> => {
    return await tool('compose_attach_image', { draft_id: id, file: imageFile(role), role });
  };

  /**
   * Attaches an optional named reference image to a draft.
   */
  const attachReference = async (id: string, key = 'outfit', purpose = 'Use the clothing cut and fabric', fileRole = 'outfit'): Promise<any> => {
    return await tool('compose_attach_image', { draft_id: id, file: imageFile(fileRole), purpose, reference_key: key, role: 'reference' });
  };

  /**
   * Creates a draft with its scene and person attached.
   */
  const draftWithImages = async (): Promise<any> => {
    const draft = await tool('compose_create');
    await attach(draft.id, 'scene');

    return await attach(draft.id, 'person');
  };

  /**
   * Connects and creates a draft that is ready to generate.
   */
  const prepared = async () => {
    await connect();
    const draft = await draftWithImages();
    await tool('compose_update', { boxes: layout(), draft_id: draft.id, prompt: CAPTION });
    const ref: WireRef = { draft_id: draft.id, request_id: 'request-1' };

    return { draft, ref };
  };

  /**
   * Prepares a draft and submits its first generation.
   */
  const submitted = async () => {
    const setup = await prepared();
    await tool('compose_generate', setup.ref);

    return setup;
  };

  /**
   * Submits a generation and polls it to a stored result.
   */
  const completed = async () => {
    const setup = await submitted();
    state.ready = true;
    await tool('compose_poll', setup.ref);

    return setup;
  };

  return { api, attach, attachReference, bucket, call, completed, connect, draftWithImages, encodedImage, fetch, get, images, prepared, request, requests, rpc, state, submissions, submitted, tool };
};
