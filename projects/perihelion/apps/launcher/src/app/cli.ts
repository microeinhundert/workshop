import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';
import { SecureRandom, Signature } from 'effect/crypto';

import manifest from '#package.json' with { type: 'json' };
import { launcherCommand } from '#src/app/cli/launcher-command.ts';

/**
 * What the commands need of the platform.
 */
const CommandServices = Layer.mergeAll(AppManifest.layerNoDeps, AppSeal.layerNoDeps, Signature.layerWebCrypto).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provideMerge(NodeServices.layer));

/**
 * `launcher <command>`, run on Node's own type stripping with no build step: `node src/app/cli.ts create-key --help`.
 */
Command.run(launcherCommand, {
  version: manifest.version,
}).pipe(Effect.provide(CommandServices), NodeRuntime.runMain());
