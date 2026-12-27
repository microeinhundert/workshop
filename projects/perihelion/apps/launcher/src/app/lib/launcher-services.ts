import { Effect, Function, Layer, Stream } from 'effect';

import { SourceUnknown } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * An installation that has nowhere to download the Stage from.
 */
const sourceUnknown = () => {
  return InstallState.cases.Failed.make({
    failure: SourceUnknown.make({}),
  });
};

/**
 * One value now, and none after it.
 */
const always = <Value>(value: () => Value) => {
  return Stream.concat(Stream.sync(value), Stream.never);
};

/**
 * An installation that has nowhere to download the Stage from, and says so, until the one that downloads it takes its
 * place.
 */
const stageInstallLayer = Layer.succeed(
  StageInstall,
  StageInstall.of({
    changes: always(sourceUnknown),
    installed: Effect.succeedNone,
    retry: Effect.void,
  }),
);

/**
 * A control with no Stage to run, until the one that runs it takes its place.
 */
const stageControlLayer = Layer.succeed(
  StageControl,
  StageControl.of({
    answerFlashWarning: Function.constant(Effect.void),
    changes: always(Function.constant(StageRun.cases.Stopped.make({}))),
    setTransport: Function.constant(Effect.void),
    start: Function.constant(Effect.void),
    stop: Effect.void,
  }),
);

/**
 * The services of the Launcher people download.
 */
export const launcherServices = Layer.merge(stageInstallLayer, stageControlLayer);
