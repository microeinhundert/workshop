import { Config, Layer } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { stageEndpointLayer } from '#tests/whole/stage-endpoint.ts';

/**
 * The Launcher people download, with all it does, for a test: only the folder of its files (`WHOLE_FOLDER`), the port
 * of the Stage and the folder of the voice (`WHOLE_VOICE`, one that is not there unless the test names it) are the
 * test's. It is built into a build of its own, so the Launcher people download has none of these settings.
 */
openLauncher({
  folder: Config.String('WHOLE_FOLDER'),
  services: (source, { folder, program }) => {
    return Config.String('WHOLE_VOICE').pipe(
      Config.withDefault(folder),
      Config.map((voiceFolder) => {
        return launcherServices(source, {
          folder: voiceFolder,
          program,
        });
      }),
      Layer.unwrap,
      Layer.provide(stageEndpointLayer),
      Layer.orDie,
    );
  },
});
