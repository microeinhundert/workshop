import type { VersionSource } from '@microeinhundert/updates';
import { FreeSpace } from '@microeinhundert/updates/installing';
import { Layer, type Option } from 'effect';
import { Socket } from 'effect/socket';

import { startedStageLayer } from '#src/app/lib/started-stage.ts';
import { threadedVoiceLayer, type VoicePlace } from '#src/features/announcement/api/threaded-voice.ts';
import { spokenAnnouncementsLayer } from '#src/features/announcement/lib/spoken-announcements.ts';
import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { launcherUpdateLayerNoDeps } from '#src/features/launcher-update/lib/launcher-updater.ts';
import { keptOpeningSettingLayer } from '#src/features/opening/api/kept-opening-setting.ts';
import { unrealStageControlLayer } from '#src/features/playback/api/unreal-stage-control.ts';

/**
 * The control of the Stage over the WebSocket of Electron's own Node.
 */
const stageControlLayer = unrealStageControlLayer.pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));

/**
 * What keeps the Launcher current.
 */
const launcherUpdateLayer = launcherUpdateLayerNoDeps.pipe(Layer.provide(FreeSpace.layer));

/**
 * The control of a Stage together with what serves that Stage, which the control is built on: the Stage closes before
 * what serves it, so that it never asks for something that is gone.
 */
export const stageWithServed = <Stage, StageError, Served, ServedError, ServedNeeds, Needs>(stageLayer: Layer.Layer<Stage, StageError, Needs | Served>, servedLayer: Layer.Layer<Served, ServedError, ServedNeeds>) => {
  return stageLayer.pipe(Layer.provideMerge(servedLayer));
};

/**
 * The services of the Launcher: an installation that downloads the Stage from the source, the control of the Stage it
 * installs, the announcements that Stage plays, in the voice at its place, the kept setting of the Opening, and what
 * keeps the Launcher itself current.
 */
export const launcherServices = (source: Option.Option<VersionSource>, voice: VoicePlace) => {
  const stageInstallLayer = stageInstallLayerNoDeps.pipe(Layer.provide([FreeSpace.layer, Layer.succeed(LauncherStageSource, source)]));
  const announcementsLayer = spokenAnnouncementsLayer.pipe(Layer.provide(threadedVoiceLayer(voice)));

  const playbackLayer = stageWithServed(stageControlLayer.pipe(Layer.provide(startedStageLayer)), announcementsLayer);

  return Layer.mergeAll(stageInstallLayer, launcherUpdateLayer, playbackLayer, keptOpeningSettingLayer);
};
