import { InstallState, UpdateState } from '@microeinhundert/updates';
import { Effect, Layer, Option, Ref, Stream } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * What the recorded Stage is: how far its installation is, and whether it takes a command.
 */
interface RecordedStage {
  /**
   * What the Stage was told, in order.
   */
  readonly calls: Ref.Ref<readonly string[]>;
  readonly install: InstallState;
  readonly isRefusing?: boolean;
  /**
   * How far a newer Stage is, where a test says so: none is known of otherwise.
   */
  readonly update?: UpdateState;
}

/**
 * Writes down what the Stage was told.
 */
const recordIn = (calls: RecordedStage['calls']) => {
  return (call: string) => {
    return Ref.update(calls, (earlier) => {
      return [...earlier, call];
    });
  };
};

/**
 * An installation that stays as it is, with a Stage to start once it is installed.
 */
const stageInstallLayer = ({ calls, install, update = UpdateState.cases.Idle.make({}) }: RecordedStage) => {
  const installed = Option.liftPredicate(install, InstallState.guards.Installed);

  return Layer.succeed(
    StageInstall,
    StageInstall.of({
      changes: Stream.succeed(install),
      retry: recordIn(calls)('retry'),
      takeNewest: Effect.succeed(
        Option.map(installed, ({ version }) => {
          return {
            executable: '/stage/Perihelion',
            version,
          };
        }),
      ),
      updates: Stream.succeed(update),
    }),
  );
};

/**
 * A Stage that only writes down what it is told, or refuses it.
 */
const stageControlLayer = ({ calls, isRefusing = false }: RecordedStage) => {
  const record = recordIn(calls);

  const refused = Effect.failSync(() => {
    return StageCommandRefused.make({
      cause: new Error('a wire broke'),
    });
  });

  /**
   * Writes a command down, or refuses it.
   */
  const command = (call: string): Effect.Effect<void, StageCommandRefused> => {
    if (isRefusing) {
      return refused;
    }

    return record(call);
  };

  return Layer.succeed(
    StageControl,
    StageControl.of({
      answerFlashWarning: ({ areSoftened }) => {
        return command(`flashes softened: ${areSoftened}`);
      },
      changes: Stream.succeed(StageRun.cases.Stopped.make({})),
      setTransport: ({ isPlaying, seconds }) => {
        return command(`playing: ${isPlaying} at ${seconds}`);
      },
      start: ({ executable, version }) => {
        return record(`start ${executable} ${version}`);
      },
      stop: record('stop'),
    }),
  );
};

/**
 * The services of the routes, with a Stage that only writes down what it is told.
 */
export const recordedStageLayer = (stage: RecordedStage) => {
  return Layer.merge(stageInstallLayer(stage), stageControlLayer(stage));
};

/**
 * The services of the routes, with a Stage of which no test reads what it was told.
 */
export const stillStageLayer = (install: InstallState, update: UpdateState = UpdateState.cases.Idle.make({})) => {
  return Layer.unwrap(
    Effect.map(Ref.make<readonly string[]>([]), (calls) => {
      return recordedStageLayer({
        calls,
        install,
        update,
      });
    }),
  );
};
