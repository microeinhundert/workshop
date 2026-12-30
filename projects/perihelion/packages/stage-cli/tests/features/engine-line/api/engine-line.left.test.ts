import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, inRealTime, scriptedSpawner, type StartedProcess, untilSleeping } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, pipe, Ref, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock, TestConsole } from 'effect/testing';

import { runAttended } from '#src/features/engine-runs/api/engine-process.ts';
import { editorRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { leftProgram } from '#tests/helpers/left-program.ts';
import { GONE_PROCESS, leavePermit } from '#tests/helpers/permit-files.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * How often a run that waits looks at the engine line.
 */
const CHECK_INTERVAL = Duration.seconds(2);

/**
 * How often a program that was asked to end is looked for.
 */
const END_CHECK_INTERVAL = Duration.millis(100);

/**
 * The editor's run of the stage project, in its turn on the engine line.
 */
const editorInTurn = Effect.flatMap(StageProject, (stageProject) => {
  return runAttended(editorRun(STAND_IN_ENGINE, stageProject));
});

/**
 * The name of a request by one of its files on the line.
 */
const nameOf = String.replace(/\.(?:permit|ticket)$/u, '');

/**
 * The switch an engine program carries for the turn of a name.
 */
const markOf = (name: string) => {
  return `-EngineTurn=${name}`;
};

/**
 * A spawner that asks the host's own process list and starts no other program: the command line of each engine program
 * it was given, and the requests that were on the line as it was given one.
 */
const engineSpawner = Effect.fnUntraced(function* (engineLine: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const onLine = yield* Ref.make<readonly string[]>([]);
  const scripted = scriptedSpawner(started, passingTools);

  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      if (ChildProcess.isStandardCommand(command) && command.command === 'ps') {
        return yield* childProcessSpawner.spawn(command);
      }

      const files = yield* fileSystem.readDirectory(engineLine);

      yield* Ref.set(onLine, pipe(files, Array.map(nameOf), Array.dedupe));

      return yield* scripted.spawn(command);
    }),
  );

  return {
    lines: Effect.map(Ref.get(started), (processes) => {
      return Array.map(processes, ({ line }) => {
        return line;
      });
    }),
    onLine: Ref.get(onLine),
    spawner,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The engine line behind a killed command line', (it) => {
  it.effect('marks an engine program with the name its turn has on the line', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const { engineLine } = yield* StageProject.pipe(inStage(project));
      const { lines, onLine, spawner } = yield* engineSpawner(engineLine);

      yield* editorInTurn.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

      const [names, started] = yield* Effect.all([onLine, lines], {
        concurrency: 1,
      });

      const marks = Array.map(started, (line) => {
        return pipe(line, String.split(' '), Array.lastNonEmpty);
      });

      assert.strictEqual(names.length, 1);
      assert.deepStrictEqual(marks, Array.map(names, markOf));
    });
  });

  it.effect('waits for the unattended engine program of a killed command line, which it ends, and then runs', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const { engineLine } = yield* StageProject.pipe(inStage(project));
      const { spawner } = yield* engineSpawner(engineLine);

      const { ended, turn } = yield* leftProgram({
        switches: ['-AgentMode'],
      });

      yield* leavePermit(engineLine, {
        holder: 'the capture in /elsewhere',
        name: turn,
        process: GONE_PROCESS,
      });

      const editor = yield* editorInTurn.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), (run) => {
        return forkUntilSleeping(run, END_CHECK_INTERVAL);
      });

      const signal = yield* ended;

      yield* TestClock.adjust(END_CHECK_INTERVAL);
      yield* untilSleeping(editor, CHECK_INTERVAL);
      yield* TestClock.adjust(CHECK_INTERVAL);
      yield* Fiber.join(editor).pipe(inRealTime('The editor’s turn, which asks the process list'));

      const told = yield* TestConsole.errorLines;

      assert.strictEqual(signal, 'SIGTERM');
      assert.deepStrictEqual(told, [
        'Waiting for the engine line, which lets one engine run of the host go at a time: ahead of the editor is the capture in /elsewhere (its command line has ended, but its program still runs).',
        'The editor took its turn after 2s.',
      ]);
    });
  });
});
