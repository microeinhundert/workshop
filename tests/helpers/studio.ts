import { Effect } from 'effect';
import { vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';

import { png } from './images.ts';
import { stubProvider } from './provider-stub.ts';
import { rpcClients } from './rpc-client.ts';
import { scenarios } from './scenarios.ts';
import { createHandler, type HandlerOptions } from './studio-handler.ts';
import { toolCalls } from './tool-calls.ts';
import { createGet, createSend } from './transport.ts';

/**
 * Per-test replacements for the fixture's defaults.
 */
export interface StudioOptions extends HandlerOptions {
  readonly result?: Uint8Array<ArrayBuffer>;
}

/**
 * The Studio fixture one test owns.
 */
/**
 * Silences the Worker's structured logs while keeping them inspectable through `vi.spyOn(console, level)`.
 */
const silenceConsole = Effect.sync(() => {
  for (const level of ['info', 'warn'] as const) {
    vi.spyOn(console, level).mockReturnValue(undefined);
  }
});

/**
 * Each test owns its storage, provider state and automatically restored mocks.
 */
export const studio = Effect.fn('studio')(function* (options: StudioOptions = {}) {
  yield* silenceConsole;
  const provider = stubProvider(options.result ?? png({ color: 32, width: 640 }));
  const bucket = new MemoryBucket();
  const handler = createHandler(bucket, provider.fetch, options);
  const request = createSend(handler);
  const rpc = rpcClients(handler);
  const tools = toolCalls(request, rpc);

  return { ...provider, ...tools, ...scenarios({ connect: tools.connect, state: provider.state, tool: tools.tool }), bucket, get: createGet(request), request, rpc };
});

/**
 * The Studio fixture one test owns.
 */
export type Studio = Effect.Success<ReturnType<typeof studio>>;
