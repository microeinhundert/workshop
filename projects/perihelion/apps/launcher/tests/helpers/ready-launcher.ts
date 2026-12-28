import { Effect, MutableRef, Schema } from 'effect';

import { StageSource } from '#src/features/install/model/stage-source.ts';
import { freshLauncher, offer } from '#tests/helpers/install-runs.ts';
import type { LauncherSource } from '#tests/helpers/launcher-builds.ts';
import { openedLauncher } from '#tests/helpers/opened-launcher.ts';
import { packagedStage } from '#tests/helpers/packaged-stage.ts';
import { standInScript } from '#tests/helpers/playback/stage-fixtures.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';

/**
 * The only folders of programs an app that the Finder opens knows.
 */
const FINDER_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';

/**
 * Writes a source as the texts of its setting.
 */
const encodeSource = Schema.encodeEffect(StageSource);

/**
 * A Launcher nobody has opened, built from the source, whose source offers a stand-in for the Stage: its folder and
 * its server, the stand-in, and what opens it, with further variables of its environment.
 */
export const readyToOpen = Effect.fnUntraced(function* (source: LauncherSource) {
  const build = yield* builtLauncher(source);
  const launcher = yield* freshLauncher;
  const { announcementsVariables, endpoint, pid, reportVariables, script } = yield* standInScript();

  const stage = yield* packagedStage({
    program: script,
  });

  yield* offer(launcher, stage);

  const stageSource = yield* Effect.fromOption(MutableRef.get(launcher.source));
  const { list, publicKey } = yield* encodeSource(stageSource);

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
