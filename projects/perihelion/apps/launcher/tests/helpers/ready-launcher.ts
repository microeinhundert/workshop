import { Effect, MutableRef, Schema } from 'effect';

import { StageSource } from '#src/features/install/model/stage-source.ts';
import { freshLauncher, offer } from '#tests/helpers/install-runs.ts';
import { buildLauncher, openedLauncher } from '#tests/helpers/opened-launcher.ts';
import { packagedStage } from '#tests/helpers/packaged-stage.ts';
import { standInScript } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * The only folders of programs an app that the Finder opens knows.
 */
const FINDER_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';

/**
 * Writes a source as the texts of its setting.
 */
const encodeSource = Schema.encodeEffect(StageSource);

/**
 * A Launcher nobody has opened, built from the folder, whose source offers a stand-in for the Stage: its folder and
 * its server, the stand-in, and what opens it, with further variables of its environment.
 */
export const readyToOpen = Effect.fnUntraced(function* (folder: string) {
  const build = yield* buildLauncher(folder);
  const launcher = yield* freshLauncher;
  const { announcementsVariables, endpoint, pid, reportVariables, script } = yield* standInScript();

  const stage = yield* packagedStage({
    program: script,
  });

  yield* offer(launcher, stage);

  const source = yield* Effect.fromOption(MutableRef.get(launcher.source));
  const { list, publicKey } = yield* encodeSource(source);

  return {
    announcementsVariables,
    folder: launcher.folder,
    open: (variables: { readonly [Name in string]: string } = {}) => {
      return openedLauncher(build, {
        PATH: FINDER_PATH,
        PERIHELION_STAGE_KEY: publicKey,
        PERIHELION_STAGE_RELEASES: list,
        WHOLE_FOLDER: launcher.folder,
        WHOLE_STAGE_PORT: `${endpoint.webSocketPort}`,
        ...variables,
      });
    },
    pid,
    reportVariables,
    server: launcher.server,
  };
});
