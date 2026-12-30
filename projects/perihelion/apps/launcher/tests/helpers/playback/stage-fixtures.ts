import { NodeSocket, NodeSocketServer } from '@effect/platform-node';
import { DigitsNumberSchema, PROCESS_GRACE, type ProcessRun, runProcess, signalProcess, unindent } from '@microeinhundert/effect-kit';
import { type RemoteEndpoint, STAGE_API_VERSION, STAGE_ENDPOINT, StageEndpoint, StageRemote, webSocketRemoteControlLayer } from '@microeinhundert/perihelion-remote-control';
import { inRealTime, temporaryDirectory } from '@microeinhundert/test-kit';
import { type InstalledVersion, VersionNumber } from '@microeinhundert/updates';
import { Array, Context, Deferred, Duration, Effect, Fiber, FileSystem, Function, Layer, Match, Order, Path, pipe, type Predicate, Schedule, Schema, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { Socket } from 'effect/socket';

import { unrealStageControlLayer } from '#src/features/playback/api/unreal-stage-control.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { starterOf } from '#tests/helpers/playback/program-starter.ts';

/**
 * How a stand-in for the Stage behaves. It ends by itself before it runs where it
 * crashes and where its window is closed. A late one serves only a while after
 * its start, and a dropping one breaks its connections as a Show is started.
 */
export type StandInHabit = 'closing' | 'crashing' | 'dropping' | 'late' | 'serving' | 'silent' | 'stubborn';

/**
 * How a stand-in for the Stage differs from one that serves at once and speaks the Launcher's version.
 */
interface StandInOptions {
  readonly habit?: StandInHabit;
  /**
   * The port it serves on, a free one where none is given.
   */
  readonly port?: number;
  readonly version?: number;
}

/**
 * The version a stand-in is installed as.
 */
export const STAND_IN_VERSION = VersionNumber.make('1.4.0');

/**
 * The limits of the tests: short, but for a start, which has to load Node.
 */
const TEST_LIMITS = {
  answer: Duration.seconds(1),
  check: Duration.millis(200),
  reconnect: Duration.seconds(1),
  start: Duration.seconds(20),
};

/**
 * How long a test waits for the Stage to come to a state: longer than the grace a process gets to end.
 */
const STATE_WAIT = Duration.seconds(25);

/**
 * How long a case may take that starts processes and ends them, on a machine that is busy.
 */
export const CASE_TIMEOUT = Duration.seconds(60);

/**
 * Reads the process id a program wrote.
 */
export const decodePid = Schema.decodeEffect(DigitsNumberSchema);

/**
 * A port of the loopback address nothing listens on.
 */
export const freePort = Effect.gen(function* () {
  const server = yield* NodeSocketServer.make({
    host: '127.0.0.1',
    port: 0,
  });

  return yield* Match.value(server.address).pipe(
    Match.tag('UnixPathAddress', () => {
      return Effect.die('the server listens on no port');
    }),
    Match.orElse(({ port }) => {
      return Effect.succeed(port);
    }),
  );
}).pipe(Effect.scoped);

/**
 * Writes a program into a folder of its own and gives its path.
 */
export const programOf = Effect.fnUntraced(function* (script: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    stage: script,
  });

  const executable = path.join(root, 'stage');

  yield* fileSystem.chmod(executable, 0o755);

  return executable;
});

/**
 * The path of Node, for a stand-in started by an app whose own `PATH` does not lead to it, as one from the Finder.
 */
const nodePath = runProcess(
  ChildProcess.make('which', ['node'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  }),
).pipe(
  Effect.map(({ stdout }) => {
    return String.trim(stdout);
  }),
);

/**
 * The lines of a file in their order, but for those that are empty: what a stand-in was
 * told of where it reports to, or of where the announcements are, one variable a line.
 */
const linesOf = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);

  return pipe(String.split(text, '\n'), Array.filter(String.isNonEmpty), Array.sort(Order.String));
});

/**
 * Reads the command a stand-in was last told to start the Show with, by its fields on the wire.
 */
const decodeStart = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

/**
 * What a stand-in does once it has noted its process. Node loads for seconds on a busy machine, so only one that serves
 * waits for it: the shell itself ends as one that crashes or is closed does, and is silent.
 */
const behaviourOf = (habit: StandInHabit, serving: string) => {
  return Match.value(habit).pipe(
    Match.when('crashing', Function.constant('exit 1')),
    Match.when('closing', Function.constant('exit 0')),
    Match.when('silent', Function.constant('exec sleep 3600')),
    Match.whenOr('dropping', 'late', 'serving', 'stubborn', Function.constant(serving)),
    Match.exhaustive,
  );
};

/**
 * What stands in for the packaged Stage: the text of its program, where it answers, the id of its process once it has
 * started, and how it was last told to start the Show. The shell writes the id before Node takes its place under the
 * same one, so a busy machine that loads Node slowly holds no test up; the id does not say that Node runs.
 */
export const standInScript = Effect.fnUntraced(function* ({ habit = 'serving', port, version = STAGE_API_VERSION }: StandInOptions = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const free = yield* freePort;
  const node = yield* nodePath;
  const notes = yield* temporaryDirectory();
  const pidFile = path.join(notes, 'pid');
  const program = path.join(import.meta.dirname, 'stand-in-program.ts');

  return {
    announcementsVariables: linesOf(`${pidFile}.announcements`),
    endpoint: {
      ...STAGE_ENDPOINT,
      webSocketPort: port ?? free,
    },
    hasRun: fileSystem.exists(pidFile),
    // Fails until the script has written the id.
    pid: Effect.flatMap(fileSystem.readFileString(pidFile), decodePid).pipe(Effect.retry(Schedule.spaced(Duration.millis(50))), inRealTime('the stand-in naming its process', STATE_WAIT)),
    reportVariables: linesOf(`${pidFile}.environment`),
    script: unindent`
      #!/bin/sh
      env | grep '^SENTRY_' > '${pidFile}.environment'
      env | grep '^PERIHELION_ANNOUNCEMENTS_' > '${pidFile}.announcements'
      printf '%s' $$ > '${pidFile}'
      ${behaviourOf(habit, `STAGE_HABIT=${habit} STAGE_PID_FILE='${pidFile}' STAGE_PORT=${port ?? free} STAGE_VERSION=${version} exec '${node}' '${program}' "$@"`)}
    `,
    showStart: Effect.flatMap(fileSystem.readFileString(`${pidFile}.start`), decodeStart),
  };
});

/**
 * A program that stands in for the packaged Stage: where it
 * answers, its path, and the id of its process once it has started.
 */
export const standIn = Effect.fnUntraced(function* (options: StandInOptions = {}) {
  const { script, ...stage } = yield* standInScript(options);
  const executable = yield* programOf(script);

  return {
    ...stage,
    executable,
    version: STAND_IN_VERSION,
  };
});

/**
 * The Launcher's control of the Stage at the endpoint of a stand-in, for the scope, with other limits where a test
 * names some. A test starts a program it has with `start`, and one that is asked for with `startGiven`.
 */
export const controlAt = Effect.fnUntraced(function* (endpoint: RemoteEndpoint, changed: Partial<typeof TEST_LIMITS> = {}) {
  const limits = {
    ...TEST_LIMITS,
    ...changed,
  };

  const services = yield* unrealStageControlLayer.pipe(Layer.provide([Socket.layerWebSocketConstructorGlobal, Layer.succeed(StageEndpoint, endpoint), Layer.succeed(StageLimits, limits)]), Layer.build);

  const { start: startGiven, ...stageControl } = Context.get(services, StageControl);

  return {
    ...stageControl,
    start: (program: InstalledVersion) => {
      return startGiven(Effect.succeed(starterOf(program)));
    },
    startGiven,
  };
});

/**
 * Waits until the Stage is in a state a test accepts, and gives it.
 */
export const runWhere = Effect.fnUntraced(function* <Run extends StageRun>(stageControl: Pick<StageControl['Service'], 'changes'>, isAwaited: Predicate.Refinement<StageRun, Run>) {
  const run = yield* stageControl.changes.pipe(Stream.filter(isAwaited), Stream.runHead, inRealTime('the Stage coming to a state', STATE_WAIT));

  return yield* Effect.fromOption(run);
});

/**
 * Starts a stand-in and waits until it runs.
 */
export const startedStage = Effect.fnUntraced(function* (options: StandInOptions = {}) {
  const stage = yield* standIn(options);
  const stageControl = yield* controlAt(stage.endpoint);

  yield* stageControl.start(stage);
  yield* runWhere(stageControl, StageRun.guards.Running);

  return {
    pid: yield* stage.pid,
    stage,
    stageControl,
  };
});

/**
 * Waits until a program listens at the endpoint: a stand-in has its process id a while before it does.
 */
const listening = Effect.fnUntraced(
  function* ({ host, webSocketPort }: RemoteEndpoint) {
    const socket = yield* NodeSocket.makeNet({
      host,
      port: webSocketPort,
    });

    yield* Effect.asVoid(Socket.readerBytes(socket));
  },
  Effect.scoped,
  Effect.retry(Schedule.spaced(Duration.millis(50))),
  inRealTime('the stand-in listening', STATE_WAIT),
);

/**
 * Waits until a stand-in has ended, and fails the test then: with
 * its exit code and what it said, or with the signal that ended it.
 */
const endedEarly = Effect.fnUntraced(function* <Failure extends Error>(running: Fiber.Fiber<ProcessRun, Failure>) {
  const ending = yield* Effect.match(Fiber.join(running), {
    onFailure: ({ message }) => {
      return message;
    },
    onSuccess: ({ exitCode, stderr, stdout }) => {
      return `exit code ${exitCode}\n${stdout}${stderr}`;
    },
  });

  return yield* Effect.die(`the stand-in ended before it listened: ${ending}`);
});

/**
 * A stand-in as {@link startedElsewhere} starts it.
 */
interface StageElsewhere<Failure> {
  readonly endpoint: RemoteEndpoint;
  readonly executable: string;
  readonly pid: Effect.Effect<number, Failure>;
}

/**
 * Starts a stand-in the layer knows nothing of, as a person who starts the Stage from the project does, for the scope,
 * and waits until it listens on its port. One that ends before it does fails the test.
 */
export const startedElsewhere = Effect.fnUntraced(function* <Failure>(stage: StageElsewhere<Failure>) {
  const command = ChildProcess.make(stage.executable, ['-RCWebControlEnable'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const running = yield* Effect.forkScoped(runProcess(command));

  yield* Effect.raceFirst(listening(stage.endpoint), endedEarly(running));

  return yield* stage.pid;
});

/**
 * Whether the group a process led has a process left.
 */
export const isGroupLeft = Effect.fnUntraced(function* (pid: number) {
  const outcome = yield* signalProcess({
    group: true,
    id: pid,
    signal: 'probe',
  });

  return outcome !== 'gone';
});

/**
 * Waits until the process whose id a program wrote to the file has ended, whatever it has left behind.
 */
export const endOf = Effect.fnUntraced(
  function* (pidFile: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const text = yield* fileSystem.readFileString(pidFile);
    const pid = yield* decodePid(text);

    const outcome = yield* signalProcess({
      group: false,
      id: pid,
      signal: 'probe',
    });

    if (outcome !== 'gone') {
      return yield* Effect.fail('the process runs on');
    }
  },
  Effect.retry(Schedule.spaced(Duration.millis(10))),
  inRealTime('the process ending', STATE_WAIT),
);

/**
 * Stops a process in its tracks, so that it neither answers nor ends, as one that hangs.
 */
export const freeze = (pid: number) => {
  return runProcess(
    ChildProcess.make('kill', ['-STOP', `${pid}`], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * A client of the test's own at a stand-in's endpoint, for the scope.
 */
export const clientOf = Effect.fnUntraced(function* (endpoint: RemoteEndpoint) {
  const connection = yield* webSocketRemoteControlLayer(endpoint).pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal), Layer.build);

  return yield* Effect.provideContext(StageRemote.make, connection);
});

/**
 * A spawner that starts every command as before, and the id of the program's process, known as soon as it is started:
 * for a Stage that may be ended before it has written its id itself.
 */
export const namingSpawner = Effect.fnUntraced(function* (executable: string) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const started = yield* Deferred.make<ChildProcessSpawner.ProcessId>();

  const spawner = ChildProcessSpawner.make((command) => {
    const spawned = childProcessSpawner.spawn(command);

    if (ChildProcess.isStandardCommand(command) && command.command === executable) {
      return Effect.tap(spawned, ({ pid }) => {
        return Deferred.succeed(started, pid);
      });
    }

    return spawned;
  });

  return {
    pid: Deferred.await(started).pipe(inRealTime('the Stage being started', STATE_WAIT)),
    spawner,
  };
});

/**
 * Runs an effect on a machine without `lsof`: every other command is started as before.
 */
export const withoutListing = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const without = ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && command.command === 'lsof') {
      return childProcessSpawner.spawn(
        ChildProcess.make('no-such-program', [], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
      );
    }

    return childProcessSpawner.spawn(command);
  });

  return yield* Effect.provideService(effect, ChildProcessSpawner.ChildProcessSpawner, without);
});
