import { InstallState, UpdateState } from '@microeinhundert/updates';
import { Effect, Function, Layer, Option, Ref, Stream } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { type StageCommandFailure, StageCommandRefused, StageCommandUnanswered } from '#src/features/playback/model/playback-failures.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { starterOf } from '#tests/helpers/playback/program-starter.ts';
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
  /**
   * Whether a Stage is starting or runs already, so that no other one starts.
   */
  readonly isUnderway?: boolean;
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
  const record = recordIn(calls);

  const starter = Option.map(Option.liftPredicate(install, InstallState.guards.Installed), ({ version }) => {
    return starterOf({
      executable: '/stage/Perihelion',
      version,
    });
  });

  return Layer.succeed(
    StageInstall,
    StageInstall.of({
      changes: Stream.succeed(install),
      retry: record('retry'),
      starter: Effect.as(record('ask what starts'), starter),
      updates: Stream.succeed(update),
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
 * A start that writes down the Stage it is given, and does nothing where one is underway already.
 */
const recordedStart = ({ calls, isUnderway = false }: RecordedStage): StageControl['Service']['start'] => {
  return (starter) => {
    const started = Effect.flatMap(starter, ({ run }) => {
      return run(({ executable, version }) => {
        return recordIn(calls)(`start ${executable} ${version}`);
      });
    });

    return Effect.when(started, Effect.succeed(!isUnderway));
  };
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
      start: recordedStart(stage),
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
