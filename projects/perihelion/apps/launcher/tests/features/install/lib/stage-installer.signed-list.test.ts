import { layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { packagedStage, runLauncher, signingArguments, WHOLE_LAUNCHER_APP } from '@microeinhundert/perihelion-launcher-cli/testing';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { failureTag } from '@microeinhundert/updates/testing';
import { Effect, Layer, Option, Path, Struct } from 'effect';

import { FirstStage, freshLauncher, installSuiteLayer, openedToEnd } from '#tests/helpers/install-runs.ts';
import { serveList } from '#tests/helpers/served-list.ts';

/**
 * A launcher that has never been opened, whose source serves a list the commands
 * have signed: a Stage it can drive, and a newer one for the Launchers after it.
 */
const servedList = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcher = yield* freshLauncher;
  const list = path.join(launcher.folder, 'signed-list.json');
  const firstStage = yield* FirstStage;

  const later = yield* packagedStage({
    apiVersion: STAGE_API_VERSION + 1,
    version: '2.0.0',
  });

  yield* runLauncher([...signingArguments(launcher.keyFile, firstStage, list), '--new-list']);
  yield* runLauncher(signingArguments(launcher.keyFile, later, list));
  yield* serveList(launcher, list, [firstStage, later]);

  return {
    later,
    launcher,
    list,
    stage: firstStage,
  };
});

// The clock is the real one, for the server's sake.
layer(Layer.merge(installSuiteLayer, WHOLE_LAUNCHER_APP), {
  excludeTestServices: true,
})('A list the commands have signed', (it) => {
  it.effect('still has the Stage of a Launcher once a newer Stage speaks another version of the API', () => {
    return Effect.gen(function* () {
      const { launcher, stage } = yield* servedList;
      const { installed } = yield* openedToEnd(launcher);

      assertSome(Option.map(installed, Struct.get('version')), stage.version);
    });
  });

  it.effect('is taken where the spare key alone has signed it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const list = path.join(launcher.folder, 'signed-list.json');
      const firstStage = yield* FirstStage;

      yield* runLauncher([...signingArguments(launcher.spareKeyFile, firstStage, list), '--new-list']);
      yield* serveList(launcher, list, [firstStage]);
      const { installed } = yield* openedToEnd(launcher);

      assertSome(Option.map(installed, Struct.get('version')), firstStage.version);
    });
  });

  it.effect('loses a Stage by remove-stage-version alone', () => {
    return Effect.gen(function* () {
      const { later, launcher, list, stage } = yield* servedList;

      yield* runLauncher(['remove-stage-version', '--private-key', launcher.keyFile, '--list', list, '--stage-version', stage.version, '--platform', stage.platform]);
      yield* serveList(launcher, list, [stage, later]);
      const { states } = yield* openedToEnd(launcher);

      assertSome(failureTag(states), 'VersionMissing');
    });
  });
});
