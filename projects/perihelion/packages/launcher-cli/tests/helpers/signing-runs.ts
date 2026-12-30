import { NodeServices } from '@effect/platform-node';
import { commandRuns } from '@microeinhundert/test-kit';
import { Layer } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { launcherCommand } from '#src/app/cli/launcher-command.ts';
import type { PackagedStage } from '#tests/helpers/packaged-stage.ts';
import { WHOLE_LAUNCHER_APP } from '#tests/helpers/whole-launcher-app.ts';

/**
 * What the commands need, on a machine that finds every app as {@link WHOLE_LAUNCHER_APP} says.
 */
export const COMMAND_PLATFORM = Layer.mergeAll(NodeServices.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)), WHOLE_LAUNCHER_APP);

/**
 * Runs `launcher` on arguments.
 */
export const runLauncher = commandRuns(launcherCommand);

/**
 * The arguments that sign a packaged Stage with a key into a list.
 */
export const signingArguments = (key: string, stage: PackagedStage, list: string) => {
  const named = ['--stage-version', stage.version, '--api-version', `${stage.apiVersion}`, '--platform', stage.platform, '--executable', stage.executable];

  return ['sign-stage-version', '--private-key', key, '--archive', stage.file, '--list', list, ...named];
};
