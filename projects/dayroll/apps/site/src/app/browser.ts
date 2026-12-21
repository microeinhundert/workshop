import { BrowserHost } from '@effect/ui/html';
import { Effect, Layer, Option, Predicate, Stream } from 'effect';

import { HostEvents } from '#src/shared/api/host.ts';
import { Studio } from '#src/shared/ui/studio/studio.ts';

/**
 * The document owns this container and the browser owns the lifetime of the mount.
 */
const stage = document.querySelector('#stage');

/**
 * A direct visit has no MCP peer. Only the embedded view opens a message channel.
 */
const host = Layer.succeed(HostEvents, globalThis.parent === globalThis.self ? Option.none() : Option.some(Stream.fromEventListener<MessageEvent>(globalThis, 'message')));

if (Predicate.isNotNull(stage)) {
  BrowserHost.mount(
    Studio,
    {
      language: navigator.language,
    },
    stage,
  ).pipe(Layer.provide(host), Layer.launch, Effect.runFork);
}
