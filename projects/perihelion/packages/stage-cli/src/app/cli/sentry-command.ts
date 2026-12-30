import { NodeHttpClient } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { fetchPlugin } from '#src/features/plugin/lib/fetch-plugin.ts';
import { sentryPlugin } from '#src/features/plugin/model/sentry-plugin.ts';
import { HostPlatform } from '#src/shared/api/host-platform.ts';

/**
 * `sentry`: puts Sentry's plugin into the project, with which a build of the stage can report its faults. It alone of
 * the commands asks the network, so it builds the client itself.
 */
export const sentryCommand = Command.make(
  'sentry',
  {},
  Effect.fnUntraced(function* () {
    const hostPlatform = yield* HostPlatform;
    const network = yield* Layer.build(NodeHttpClient.layerUndici);

    yield* Effect.provideContext(fetchPlugin(sentryPlugin(hostPlatform)), network);
  }, Effect.scoped),
).pipe(
  Command.withDescription(
    "Fetch Sentry's plugin for Unreal (353 MB from its releases on GitHub, of which 9 MB stay), check its size and hash, patch it and put it into Plugins/Sentry, so the next build of the stage can report its faults; it fetches nothing where it is there already",
  ),
);
