import { packagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import { VersionSource } from '@microeinhundert/updates';
import { Array, Effect, MutableRef, Schema } from 'effect';

import { freshLauncher, offer, type TestLauncher } from '#tests/helpers/install-runs.ts';
import type { LauncherSource } from '#tests/helpers/launcher-builds.ts';
import { openedLauncher } from '#tests/helpers/opened-launcher.ts';
import { standInScript } from '#tests/helpers/playback/stage-fixtures.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';

/**
 * The only folders of programs an app that the Finder opens knows.
 */
const FINDER_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';

/**
 * Writes a source as the texts of its setting.
 */
const encodeSource = Schema.encodeEffect(VersionSource);

/**
 * A stand-in for the Stage that ends before it runs, for the port of another.
 */
const crashingAt = (port: number) => {
  return standInScript({
    habit: 'crashing',
    port,
  });
};

/**
 * Makes what offers a program as a version of the Stage on a launcher's source, in the place of what it offered.
 */
const versionOfferer = (launcher: TestLauncher, program: string) => {
  return Effect.fnUntraced(function* (version: string) {
    const stage = yield* packagedStage({
      program,
      version,
    });

    yield* offer(launcher, stage);
  });
};

/**
 * A Launcher nobody has opened, built from the source, whose Versions are those of a stand-in for the Stage: its folder
 * and its server, the stand-in, what offers another version of it, what offers one that ends before it runs, and what
 * opens the Launcher, with further variables of its environment.
 */
export const readyToOpen = Effect.fnUntraced(function* (source: LauncherSource) {
  const build = yield* builtLauncher(source);
  const launcher = yield* freshLauncher;
  const { announcementsVariables, endpoint, pid, reportVariables, script } = yield* standInScript();

  const crashing = yield* crashingAt(endpoint.webSocketPort);
  const offerVersion = versionOfferer(launcher, script);

  yield* offerVersion('1.0.0');

  const stageSource = yield* Effect.fromOption(MutableRef.get(launcher.source));
  const { list, publicKeys } = yield* encodeSource(stageSource);

  return {
    announcementsVariables,
    folder: launcher.folder,
    offerCrashing: versionOfferer(launcher, crashing.script),
    offerVersion,
    open: (variables: { readonly [Name in string]: string } = {}) => {
      return openedLauncher(build, {
        PATH: FINDER_PATH,
        // Beside that of the Stage, where nobody serves one.
        PERIHELION_LAUNCHER_VERSIONS: `${list}.launcher`,
        PERIHELION_STAGE_VERSIONS: list,
        PERIHELION_VERSION_KEYS: Array.join(publicKeys, ','),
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
