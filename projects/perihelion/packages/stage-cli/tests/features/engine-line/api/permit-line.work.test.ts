import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { failing, forkUntilSleeping, scriptedSpawner, type StartedProcess, structuredLogs, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, Function, Layer, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock, TestConsole } from 'effect/testing';

import { noteProgram, type PermitLine, withPermit } from '#src/features/engine-line/api/permit-line.ts';
import { ProcessListUnanswered } from '#src/features/engine-line/model/engine-line-failures.ts';
import { arrivingNow, GONE_PROCESS, leavePermit, livingProcess } from '#tests/helpers/permit-files.ts';
import { busyWith, filesIn, lineIn, requestOf } from '#tests/helpers/permit-requests.ts';

/**
 * Whether work is left, as the process list answers.
 */
type WorkLeft = Effect.Effect<boolean, ProcessListUnanswered>;

/**
 * The answer of a process list that hangs, with a failure of its own each time it is asked.
 */
const UNANSWERED: WorkLeft = Effect.failSync(() => {
  return ProcessListUnanswered.make({
    message: 'it had not finished after 10s',
  });
});

/**
 * A line in a folder of its own whose requests' work is left as told,
 * until told otherwise (`tell`), and the requests it was asked about.
 */
const lineOfWork = Effect.fnUntraced(function* (first: WorkLeft) {
  const folder = yield* temporaryDirectory();
  const workLeft = yield* Ref.make(first);
  const asked = yield* Ref.make<readonly string[]>([]);

  const line: PermitLine = {
    ...lineIn(folder),
    isWorkLeft: (name) => {
      return Effect.andThen(Ref.update(asked, Array.append(name)), Effect.flatten(Ref.get(workLeft)));
    },
  };

  return {
    asked: Ref.get(asked),
    line,
    tell: (next: WorkLeft) => {
      return Ref.set(workLeft, next);
    },
  };
});

/**
 * A request that waits, forked until it does, and what it was told is ahead of it.
 */
const waitingOn = Effect.fnUntraced(function* (line: PermitLine) {
  const told = yield* Ref.make<readonly (readonly string[])[]>([]);

  const fiber = yield* forkUntilSleeping(
    withPermit(line, {
      ...requestOf('next'),
      onQueued: (ahead) => {
        return Ref.update(told, Array.append(ahead));
      },
    })(Effect.succeed('ran')),
    line.checkInterval,
  );

  return {
    fiber,
    told: Ref.get(told),
  };
});

// A test console per case, so each reads only what its own requests logged.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('Work on a permit line that outlives its request', (it) => {
  it.effect('keeps the place of a request that ended without seeing its program end, until the program has ended', () => {
    return Effect.gen(function* () {
      const { line, tell } = yield* lineOfWork(Effect.succeed(true));

      yield* withPermit(line, requestOf('lost'))(noteProgram(true));

      const kept = yield* filesIn(line.folder);
      const next = yield* waitingOn(line);

      yield* tell(Effect.succeed(false));
      yield* TestClock.adjust(line.checkInterval);

      const ran = yield* Fiber.join(next.fiber);
      const told = yield* next.told;
      const left = yield* filesIn(line.folder);

      assert.strictEqual(kept.length, 2);
      assert.deepStrictEqual(told, [['lost (its command line has ended, but its program still runs)']]);
      assert.deepStrictEqual([ran, left], ['ran', []]);
    });
  });

  it.effect('leaves the line where the program whose end the request did not see has ended after all', () => {
    return Effect.gen(function* () {
      const { asked, line } = yield* lineOfWork(Effect.succeed(false));

      yield* withPermit(line, requestOf('stopped'))(noteProgram(true));

      const left = yield* filesIn(line.folder);
      const names = yield* asked;

      assert.deepStrictEqual([left.length, names.length], [0, 1]);
    });
  });

  it.effect('is still looked for where the request saw a second program end after it lost the first', () => {
    return Effect.gen(function* () {
      const { line } = yield* lineOfWork(Effect.succeed(true));

      yield* withPermit(line, requestOf('lost'))(Effect.andThen(noteProgram(true), Effect.andThen(noteProgram(true), noteProgram(false))));

      const kept = yield* filesIn(line.folder);

      assert.strictEqual(kept.length, 2);
    });
  });

  it.effect('is still looked for where the request noted an end no start belongs to before it lost its program', () => {
    return Effect.gen(function* () {
      const { line } = yield* lineOfWork(Effect.succeed(true));

      yield* withPermit(line, requestOf('lost'))(Effect.andThen(noteProgram(false), noteProgram(true)));

      const kept = yield* filesIn(line.folder);

      assert.strictEqual(kept.length, 2);
    });
  });

  it.effect('is not looked for where the request saw its program end, or started none', () => {
    return Effect.gen(function* () {
      const { asked, line } = yield* lineOfWork(Effect.succeed(true));

      yield* withPermit(line, requestOf('seen'))(Effect.andThen(noteProgram(true), noteProgram(false)));
      yield* withPermit(line, requestOf('idle'))(Effect.void);

      const left = yield* filesIn(line.folder);
      const names = yield* asked;

      assert.deepStrictEqual([left, names], [[], []]);
    });
  });

  it.effect('counts as running where the process list does not answer: the busy failure says why, and the log says so once', () => {
    return Effect.gen(function* () {
      const { line } = yield* lineOfWork(UNANSWERED);

      yield* leavePermit(line.folder, {
        holder: 'the capture',
        process: GONE_PROCESS,
      });

      const next = yield* waitingOn(line);

      yield* TestClock.adjust(line.maximumWait);

      const failure = yield* Effect.flip(Fiber.join(next.fiber));
      const logged = yield* TestConsole.logLines;

      deepStrictEqual(failure, busyWith(['the capture (its command line has ended, and its program could not be looked for: it had not finished after 10s)']));
      assert.deepStrictEqual(logged, [
        {
          annotations: {
            holder: 'the capture',
            reason: 'it had not finished after 10s',
          },
          message: 'process_list_unanswered',
        },
      ]);
    });
  });

  it.effect('keeps the place of a request whose program the process list could not be asked for as it ended', () => {
    return Effect.gen(function* () {
      const { line } = yield* lineOfWork(UNANSWERED);

      yield* withPermit(line, requestOf('lost'))(noteProgram(true));

      const kept = yield* filesIn(line.folder);

      assert.strictEqual(kept.length, 2);
    });
  });

  it.effect('counts a request as running, and says why, where the process list does not say since when its process lives', () => {
    return Effect.gen(function* () {
      const { line } = yield* lineOfWork(Effect.succeed(false));
      const name = yield* arrivingNow;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      yield* leavePermit(line.folder, {
        holder: 'the capture',
        name,
        process: yield* livingProcess,
      });

      const next = yield* waitingOn(line).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(failing('')))));
      const told = yield* next.told;

      yield* Fiber.interrupt(next.fiber);

      assert.deepStrictEqual(told, [['the capture (its process could not be looked for: it ended with exit code 1)']]);
    });
  });
});
