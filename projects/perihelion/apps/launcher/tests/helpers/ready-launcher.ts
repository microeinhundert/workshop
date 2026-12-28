import { VersionSource } from '@microeinhundert/updates';
import { Array, Effect, MutableRef, Schema } from 'effect';

import { freshLauncher, offer, type TestLauncher } from '#tests/helpers/install-runs.ts';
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
 * A Launcher nobody has opened, built from the folder, whose source offers a stand-in for the Stage: its folder and
 * its server, the stand-in, what offers another version of it, what offers one that ends before it runs, and what opens
 * the Launcher, with further variables of its environment.
 */
export const readyToOpen = Effect.fnUntraced(function* (folder: string) {
  const build = yield* buildLauncher(folder);
  const launcher = yield* freshLauncher;
  const { endpoint, pid, reportVariables, script } = yield* standInScript();

  const crashing = yield* crashingAt(endpoint.webSocketPort);
  const offerVersion = versionOfferer(launcher, script);

  yield* offerVersion('1.0.0');

  const source = yield* Effect.fromOption(MutableRef.get(launcher.source));
  const { list, publicKeys } = yield* encodeSource(source);

  return {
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
