import { Effect, Function, Layer, Option, Ref, Stream } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { type StageCommandFailure, StageCommandRefused, StageCommandUnanswered } from '#src/features/playback/model/playback-failures.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { recordedOpeningLayer } from '#tests/helpers/recorded-opening.ts';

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
   * Whether the answer to every command is lost.
   */
  readonly isSilent?: boolean;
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
const stageInstallLayer = ({ calls, install }: RecordedStage) => {
  const installed = Option.liftPredicate(install, InstallState.guards.Installed);

  return Layer.succeed(
    StageInstall,
    StageInstall.of({
      changes: Stream.succeed(install),
      installed: Effect.succeed(
        Option.map(installed, ({ version }) => {
          return {
            executable: '/stage/Perihelion',
            version,
          };
        }),
      ),
      retry: recordIn(calls)('retry'),
    }),
  );
};

/**
 * Where a move of the transport ends, in words.
 */
const placeOf = (seconds: number | undefined): string => {
  return Option.match(Option.fromUndefinedOr(seconds), {
    onNone: Function.constant('where it stands'),
    onSome: (sought) => {
      return `at ${sought}`;
    },
  });
};

/**
 * Writes a command to the Stage down, refuses it, or does not answer it.
 */
const commandIn = ({ calls, isRefusing = false, isSilent = false }: RecordedStage) => {
  const refused = Effect.failSync(() => {
    return StageCommandRefused.make({
      cause: new Error('a wire broke'),
    });
  });

  const unanswered = Effect.failSync(() => {
    return StageCommandUnanswered.make({
      cause: new Error('a wire broke'),
    });
  });

  return (call: string): Effect.Effect<void, StageCommandFailure> => {
    if (isRefusing) {
      return refused;
    }

    if (isSilent) {
      return unanswered;
    }

    return recordIn(calls)(call);
  };
};

/**
 * A Stage that only writes down what it is told, or refuses it.
 */
const stageControlLayer = (stage: RecordedStage) => {
  const command = commandIn(stage);
  const record = recordIn(stage.calls);

  return Layer.succeed(
    StageControl,
    StageControl.of({
      answerFlashWarning: ({ areSoftened }) => {
        return command(`flashes softened: ${areSoftened}`);
      },
      changes: Stream.succeed(StageRun.cases.Stopped.make({})),
      setTransport: ({ isPlaying, seconds }) => {
        return command(`playing: ${isPlaying} ${placeOf(seconds)}`);
      },
      skipOpening: command('skip the Opening'),
      start: ({ executable, version }) => {
        return record(`start ${executable} ${version}`);
      },
      startShow: ({ announcement, artist, hasOpening }) => {
        return command(`start the Show, Opening: ${hasOpening}, artist: ${artist}, announcement: ${announcement}`);
      },
      stop: record('stop'),
    }),
  );
};

/**
 * The services of the routes, with a Stage and an Opening that only write down what they are told.
 */
export const recordedStageLayer = (stage: RecordedStage) => {
  return Layer.mergeAll(stageInstallLayer(stage), stageControlLayer(stage), recordedOpeningLayer(stage));
};

/**
 * The services of the routes, with a Stage of which no test reads what it was told.
 */
export const stillStageLayer = (install: InstallState) => {
  return Layer.unwrap(
    Effect.map(Ref.make<readonly string[]>([]), (calls) => {
      return recordedStageLayer({
        calls,
        install,
      });
    }),
  );
};
