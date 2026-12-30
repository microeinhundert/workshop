#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';
import { SecureRandom, Signature } from 'effect/crypto';

import { launcherCommand } from '#src/app/cli/launcher-command.ts';

/**
 * What the commands need of the platform.
 */
const CommandServices = Layer.mergeAll(AppManifest.layerNoDeps, AppSeal.layerNoDeps, Signature.layerWebCrypto).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provideMerge(NodeServices.layer));

/**
 * `launcher <command>`, which the scripts of the Launcher run in
 * its folder, on Node's own type stripping with no build step.
 */
Command.run(launcherCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(CommandServices), NodeRuntime.runMain());
