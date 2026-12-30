import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { readJson } from '@microeinhundert/perihelion-remote-control/testing';
import { bodyText, createRequests, exitStatusOf, type FetchStub, scriptedFetch, scriptedSpawner, standInSpawner, type StartedProcess, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Function, Inspectable, Option, pipe, Ref, Result, Schedule, type Schema, String, Struct, Tuple } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { CAPTURE_RECORD_TEXT, CLEAN_GAME_LOG, CLEAN_RESULT_TEXT, withEngineResult, withRunLog } from '#tests/helpers/agent-runs.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';
import { argumentsOf, withWrittenFiles, type WrittenFile } from '#tests/helpers/written-files.ts';

/**
 * The line the engine logs as a picture of a sitting begins, at the second given after the epoch.
 */
export const begunLine = (second: number, index: number) => {
  return `[1970.01.01-00.00.${String.padStart(`${second}`, 2, '0')}:000][  0]LogConsoleResponse: Display: Perihelion.Alternate: variant ${index} (Agent.Capture) in round 0.\n`;
};

/**
 * What a stage answers to a request: the body and the status.
 */
interface StageResponse {
  readonly body: Schema.Json;
  readonly status: number;
}

/**
 * A sitting's stage: how it answers a request beside the question for its version, by the text of the request, how many
 * it is sent before its engine ends, and what the engine has logged by then beside a clean run.
 */
interface SittingStage {
  readonly answer?: (request: string) => StageResponse;
  readonly begun?: string;
  readonly requests: number;
}

/**
 * An answer that takes a request.
 */
export const TAKEN = {
  body: {},
  status: 200,
};

/**
 * How long the engine runs on in real time once the stage was sent all: what the command
 * line then still does, reading a small file, takes a few milliseconds.
 */
const RUNS_ON = Duration.millis(400);

/**
 * Whether the text of a request asks for the version of the stage's API.
 */
const asksForVersion = String.includes('"GetApi"');

/**
 * The stage's Remote Control: it answers the question for its version, and every other request as given.
 */
const stageAnswering = (answer: (request: string) => StageResponse) => {
  return scriptedFetch((_input, init) => {
    const text = Inspectable.toStringUnknown(bodyText(init?.body));

    if (asksForVersion(text)) {
      return Promise.resolve(
        Response.json({
          ReturnValue: {
            Version: STAGE_API_VERSION,
            WebSocketMessages: [],
          },
        }),
      );
    }

    const { body, status } = answer(text);

    return Promise.resolve(
      Response.json(body, {
        status,
      }),
    );
  });
};

/**
 * What a stage was sent so far, in order, the question for its version left out.
 */
const sentTo = (fetch: FetchStub) => {
  return Array.filterMap(createRequests(fetch)(''), ({ init }) => {
    const text = Inspectable.toStringUnknown(bodyText(init?.body));

    if (asksForVersion(text)) {
      return Result.failVoid;
    }

    return Result.succeed(text);
  });
};

/**
 * Whether a command starts the engine rather than one of the tools beside it.
 */
const startsEngine = (command: ChildProcess.Command) => {
  return Array.contains(argumentsOf(command), '-AgentMode');
};

/**
 * The programs of a sitting: the engine, which ends once the stage was sent as many
 * requests as given, and the tools beside it, which pass; each is noted as it starts.
 */
const sittingPrograms = (started: Ref.Ref<readonly StartedProcess[]>, fetch: FetchStub, requests: number) => {
  const noting = scriptedSpawner(started, passingTools);

  const exitCode = Effect.sync(() => {
    return sentTo(fetch).length;
  }).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(10)),
      until: (count) => {
        return count >= requests;
      },
    }),
    Effect.andThen(Effect.sleep(RUNS_ON)),
    Effect.as(ChildProcessSpawner.ExitCode(0)),
  );

  const engine = standInSpawner({
    exitCode,
    exitStatus: exitStatusOf(exitCode),
  });

  return ChildProcessSpawner.make((command) => {
    const noted = noting.spawn(command);

    if (startsEngine(command)) {
      return Effect.andThen(noted, engine.spawn(command));
    }

    return noted;
  });
};

/**
 * The files of the pictures a command line takes, in the captures folder of the project.
 */
const pictureFilesOf = (project: string) => {
  return (command: ChildProcess.Command): readonly WrittenFile[] => {
    const names = pipe(
      Array.join(argumentsOf(command), ' '),
      String.matchAll(/Agent\.Capture (\S+)/gu),
      Array.fromIterable,
      Array.flatMap(([, name]) => {
        return Option.toArray(Option.fromUndefinedOr(name));
      }),
    );

    return Array.cartesianWith(names, ['.png', '.json'], (name, ending) => {
      return Tuple.make(`${project}/Saved/Agent`, String.concat(name, ending));
    });
  };
};

/**
 * Runs a command line that takes pictures of a stage it sends requests, against a stand-in engine that has written
 * every picture as it starts. Gives how it ended, what the stage was sent, the command lines started and the project.
 */
export const runSitting = Effect.fnUntraced(function* <Value, Failure, Requirements>(commandLine: Effect.Effect<Value, Failure, Requirements>, { answer = Function.constant(TAKEN), begun = begunLine(0, 0), requests }: SittingStage) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const fetch = stageAnswering(answer);

  // The command line looks every quarter second for what the engine wrote.
  const result = yield* withWrittenFiles(TestClock.withLive(commandLine), {
    filesOf: pictureFilesOf(project),
    text: CAPTURE_RECORD_TEXT,
  }).pipe(
    withEngineResult(CLEAN_RESULT_TEXT),
    withRunLog(String.concat(begun, CLEAN_GAME_LOG)),
    inStage(project),
    withEnvironment({
      UNREAL_ENGINE_ROOT: engine,
    }),
    Effect.provideService(FetchHttpClient.Fetch, fetch.run),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, sittingPrograms(started, fetch, requests)),
    Effect.result,
  );

  const processes = yield* Ref.get(started);

  return {
    lines: Array.map(processes, Struct.get('line')),
    project,
    result,
    sent: yield* Effect.forEach(sentTo(fetch), readJson, {
      concurrency: 1,
    }),
  };
});
