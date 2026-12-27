import { Config, Effect, Layer, Option } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { stageEndpointLayer } from '#tests/whole/stage-endpoint.ts';

/**
 * Has the artist of `WHOLE_ARTIST` announced as the Launcher opens, where the test names one.
 */
const announcedLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const { announce } = yield* Announcements;
    const artist = yield* Config.option(Config.String('WHOLE_ARTIST'));

    if (Option.isSome(artist)) {
      yield* announce(
        Option.some({
          name: artist.value,
          sayAs: Option.none(),
        }),
      );
    }
  }),
);

/**
 * The Launcher people download, with all it does, for a test: only the folder of its files (`WHOLE_FOLDER`), the port
 * of the Stage, the folder of the voice (`WHOLE_VOICE`, one that is not there unless the test names it) and the artist
 * it announces are the test's. It is built into a build of its own, so the Launcher people download has none of these
 * settings.
 */
openLauncher({
  folder: Config.String('WHOLE_FOLDER'),
  services: (source, { folder, program }) => {
    const servicesLayer = Config.String('WHOLE_VOICE').pipe(
      Config.withDefault(folder),
      Config.map((voiceFolder) => {
        return launcherServices(source, {
          folder: voiceFolder,
          program,
        });
      }),
      Layer.unwrap,
    );

    return announcedLayer.pipe(Layer.provideMerge(servicesLayer), Layer.provide(stageEndpointLayer), Layer.orDie);
  },
});
