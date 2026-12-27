import { Config, Effect, Layer, Struct } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { stageEndpointLayer } from '#tests/whole/stage-endpoint.ts';

/**
 * An installation that dies when the person tries it again, with the text of `REPORTED_DEFECT`.
 */
const dyingInstallLayer = Layer.effect(
  StageInstall,
  Effect.gen(function* () {
    const stageInstall = yield* StageInstall;
    const text = yield* Config.String('REPORTED_DEFECT');

    return StageInstall.of(
      Struct.assign(stageInstall, {
        // A new error each time: one that was reported is not reported again.
        retry: Effect.suspend(() => {
          return Effect.die(new Error(text));
        }),
      }),
    );
  }),
);

/**
 * The Launcher people download with one command that dies, for the test of what it reports. It is built into a build of
 * its own.
 */
openLauncher({
  folder: Config.String('WHOLE_FOLDER'),
  services: (source, voice) => {
    return Layer.orDie(dyingInstallLayer).pipe(Layer.provideMerge(launcherServices(source, voice)), Layer.provide(Layer.orDie(stageEndpointLayer)));
  },
});
