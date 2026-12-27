import { NodeHttpClient } from '@effect/platform-node';
import { Layer, type Option } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';
import { Socket } from 'effect/socket';

import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { LauncherStageSource, type StageSource } from '#src/features/install/model/stage-source.ts';
import { unrealStageControlLayer } from '#src/features/playback/api/unreal-stage-control.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';

/**
 * What an installation needs beside the Launcher's folder and its source: the network, the room of the disk, and
 * signatures.
 */
const INSTALL_PLATFORM = Layer.mergeAll(NodeHttpClient.layerUndici, FreeSpace.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));

/**
 * The control of the Stage over the WebSocket of Electron's own Node.
 */
const stageControlLayer = unrealStageControlLayer.pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));

/**
 * The services of the Launcher: an installation that downloads the Stage from the source, and the control of the Stage
 * it installs.
 */
export const launcherServices = (source: Option.Option<StageSource>) => {
  const stageInstallLayer = stageInstallLayerNoDeps.pipe(Layer.provide([INSTALL_PLATFORM, Layer.succeed(LauncherStageSource, source)]));

  return Layer.merge(stageInstallLayer, stageControlLayer);
};
