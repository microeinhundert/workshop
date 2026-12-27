import { NodeHttpClient } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { fetchPlugin } from '#src/features/plugin/lib/fetch-plugin.ts';
import { SENTRY_PLUGIN } from '#src/features/plugin/model/sentry-plugin.ts';

/**
 * `sentry`: puts Sentry's plugin into the project, with which a build of the stage can report its faults. It alone of
 * the commands asks the network, so it builds the client itself.
 */
export const sentryPluginCommand = Command.make(
  'sentry',
  {},
  Effect.fnUntraced(function* () {
    const network = yield* Layer.build(NodeHttpClient.layerUndici);

    yield* Effect.provideContext(fetchPlugin(SENTRY_PLUGIN), network);
  }, Effect.scoped),
).pipe(
  Command.withDescription(
    "Fetch Sentry's plugin for Unreal (353 MB from its releases on GitHub, of which 9 MB stay), check its size and hash, patch it and put it into Plugins/Sentry, so the next build of the stage can report its faults; it fetches nothing where it is there already",
  ),
);
