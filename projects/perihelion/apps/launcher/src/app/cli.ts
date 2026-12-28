import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AppSeal } from '@microeinhundert/updates/signing';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';
import { SecureRandom, Signature } from 'effect/crypto';

import { launcherCommand } from '#src/app/cli/launcher-command.ts';

/**
 * Version the command line reports; the workspace is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * What the commands need of the platform.
 */
const CommandServices = Layer.mergeAll(AppSeal.layerNoDeps.pipe(Layer.provide(NodeServices.layer)), NodeServices.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));

/**
 * `launcher <command>`, run on Node's own type stripping with no build step: `node src/app/cli.ts create-key --help`.
 */
Command.run(launcherCommand, {
  version: VERSION,
}).pipe(Effect.provide(CommandServices), NodeRuntime.runMain());
