import type { VersionSource } from '@microeinhundert/updates';
import { FreeSpace } from '@microeinhundert/updates/installing';
import { Effect, Layer, type Option, Struct } from 'effect';
import { Socket } from 'effect/socket';

import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { launcherUpdateLayerNoDeps } from '#src/features/launcher-update/lib/launcher-updater.ts';
import { unrealStageControlLayer } from '#src/features/playback/api/unreal-stage-control.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * The control of the Stage over the WebSocket of Electron's own Node.
 */
const stageControlLayer = unrealStageControlLayer.pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));

/**
 * What keeps the Launcher current.
 */
const launcherUpdateLayer = launcherUpdateLayerNoDeps.pipe(Layer.provide(FreeSpace.layer));

/**
 * The services of the Launcher: an installation that downloads the Stage from the source, the control of the Stage it
 * installs, and what keeps the Launcher itself current.
 */
export const launcherServices = (source: Option.Option<VersionSource>) => {
  // The Stage may only report where the person has agreed, which the reports know.
  const stageEnvironmentLayer = Layer.effect(StageEnvironment, Effect.map(Reports, Struct.get('stageVariables')));

  const stageInstallLayer = stageInstallLayerNoDeps.pipe(Layer.provide([FreeSpace.layer, Layer.succeed(LauncherStageSource, source)]));

  return Layer.mergeAll(stageInstallLayer, launcherUpdateLayer, Layer.provide(stageControlLayer, stageEnvironmentLayer));
};
