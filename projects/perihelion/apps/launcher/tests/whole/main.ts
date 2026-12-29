import { Config, Layer } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { stageEndpointLayer } from '#tests/whole/stage-endpoint.ts';

/**
 * The Launcher people download, with all it does, for a test: only the folder of
 * its files (`WHOLE_FOLDER`) and the port of the Stage are the test's. It is built
 * into a build of its own, so the Launcher people download has neither setting.
 */
openLauncher({
  folder: Config.String('WHOLE_FOLDER'),
  services: (source) => {
    return launcherServices(source).pipe(Layer.provide(Layer.orDie(stageEndpointLayer)));
  },
});
