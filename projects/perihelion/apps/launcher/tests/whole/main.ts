import { STAGE_ENDPOINT, StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { Config, Layer } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { openLauncher } from '#src/app/lib/open-launcher.ts';

/**
 * Where the test's Stage answers: on a port of its own (`WHOLE_STAGE_PORT`), so a Stage that runs on this machine is
 * never spoken to.
 */
const stageEndpointLayer = Layer.effect(
  StageEndpoint,
  Config.map(Config.Port('WHOLE_STAGE_PORT'), (webSocketPort) => {
    return {
      ...STAGE_ENDPOINT,
      webSocketPort,
    };
  }),
);

/**
 * The Launcher people download, with all it does, for a test: only the folder of its files (`WHOLE_FOLDER`) and the
 * port of the Stage are the test's. It is built into a build of its own, so the Launcher people download has neither
 * setting.
 */
openLauncher({
  folder: Config.String('WHOLE_FOLDER'),
  services: (source) => {
    return launcherServices(source).pipe(Layer.provide(Layer.orDie(stageEndpointLayer)));
  },
});
