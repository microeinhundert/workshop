import { NodeHttpClient } from '@effect/platform-node';
import type { VersionSource } from '@microeinhundert/updates';
import { FreeSpace } from '@microeinhundert/updates/installing';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { Effect, Function, Layer, type Option, Struct } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';
import { HttpClient } from 'effect/http';
import { Socket } from 'effect/socket';

import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { launcherUpdateLayerNoDeps } from '#src/features/launcher-update/lib/launcher-updater.ts';
import { unrealStageControlLayer } from '#src/features/playback/api/unreal-stage-control.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * The network, as an installation uses it. A request makes no span and carries no trace: the address of a download may
 * hold a token, and whoever serves it is told nothing of the Launcher.
 */
const downloadClientLayer = Layer.effect(HttpClient.HttpClient, Effect.map(HttpClient.HttpClient, HttpClient.transformResponse(Effect.provideService(HttpClient.TracerDisabledWhen, Function.constTrue)))).pipe(Layer.provide(NodeHttpClient.layerUndici));

/**
 * What an installation needs beside the Launcher's folder and its source: the network, the room of the disk, and
 * signatures.
 */
const INSTALL_PLATFORM = Layer.mergeAll(downloadClientLayer, FreeSpace.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));

/**
 * The control of the Stage over the WebSocket of Electron's own Node.
 */
const stageControlLayer = unrealStageControlLayer.pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));

/**
 * What keeps the Launcher current, with the Mac's own programs that look at an app.
 */
const launcherUpdateLayer = launcherUpdateLayerNoDeps.pipe(Layer.provide([INSTALL_PLATFORM, AppManifest.layerNoDeps, AppSeal.layerNoDeps]));

/**
 * The services of the Launcher: an installation that downloads the Stage from the source, the control of the Stage it
 * installs, and what keeps the Launcher itself current.
 */
export const launcherServices = (source: Option.Option<VersionSource>) => {
  // The Stage may only report where the person has agreed, which the reports know.
  const stageEnvironmentLayer = Layer.effect(StageEnvironment, Effect.map(Reports, Struct.get('stageVariables')));

  const stageInstallLayer = stageInstallLayerNoDeps.pipe(Layer.provide([INSTALL_PLATFORM, Layer.succeed(LauncherStageSource, source)]));

  return Layer.mergeAll(stageInstallLayer, launcherUpdateLayer, Layer.provide(stageControlLayer, stageEnvironmentLayer));
};
