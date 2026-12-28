import { NodeHttpClient } from '@effect/platform-node';
import { Effect, Function, Layer, type Option } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';
import { HttpClient } from 'effect/http';
import { Socket } from 'effect/socket';

import { startedStageLayer } from '#src/app/lib/started-stage.ts';
import { threadedVoiceLayer, type VoicePlace } from '#src/features/announcement/api/threaded-voice.ts';
import { spokenAnnouncementsLayer } from '#src/features/announcement/lib/spoken-announcements.ts';
import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { LauncherStageSource, type StageSource } from '#src/features/install/model/stage-source.ts';
import { keptOpeningSettingLayer } from '#src/features/opening/api/kept-opening-setting.ts';
import { unrealStageControlLayer } from '#src/features/playback/api/unreal-stage-control.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';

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
 * The services of the Launcher: an installation that downloads the Stage from the source, the control of the Stage it
 * installs, the announcements that Stage plays, in the voice at its place, and the kept setting of the Opening.
 */
export const launcherServices = (source: Option.Option<StageSource>, voice: VoicePlace) => {
  const stageInstallLayer = stageInstallLayerNoDeps.pipe(Layer.provide([INSTALL_PLATFORM, Layer.succeed(LauncherStageSource, source)]));
  const announcementsLayer = spokenAnnouncementsLayer.pipe(Layer.provide(threadedVoiceLayer(voice)));

  // The Stage closes before what serves it.
  const playbackLayer = stageControlLayer.pipe(Layer.provide(startedStageLayer), Layer.provideMerge(announcementsLayer));

  return Layer.mergeAll(stageInstallLayer, playbackLayer, keptOpeningSettingLayer);
};
