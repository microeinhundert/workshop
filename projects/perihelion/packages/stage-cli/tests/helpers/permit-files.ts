import { ownProcessId } from '@microeinhundert/effect-kit';
import { Clock, Effect, FileSystem, Number, Path, pipe, Schema, String } from 'effect';
import { TestClock } from 'effect/testing';

import { processList } from '#src/features/engine-line/api/process-list.ts';

/**
 * A process id no process has: above the highest id the system gives.
 */
export const GONE_PROCESS = 2_147_483_646;

/**
 * The id of the process every host has as long as it runs, which no request on the line can have.
 */
export const HOST_PROCESS = 1;

/**
 * The id of a process that lives as long as the tests do and is not
 * theirs: the one that started them, as the host's process list names it.
 */
export const livingProcess = Effect.gen(function* () {
  const own = yield* ownProcessId;
  const printed = yield* processList(['-o', 'ppid=', '-p', `${own}`]);

  return yield* pipe(printed, String.trim, Number.parse, Effect.fromOption);
}).pipe(Effect.orDie);

/**
 * Writes a request's record as a process on the line writes it.
 */
const encodeRecord = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      holder: Schema.String,
      process: Schema.Int,
    }),
  ),
);

/**
 * The name of the files a request that arrived at the start of 1970, before every request of a test, left on a line.
 */
const FIRST_ARRIVAL = '000000000000000-1';

/**
 * The permit a request that arrived at the start of 1970 left on a line.
 */
export const LEFT_PERMIT = `${FIRST_ARRIVAL}.permit`;

/**
 * The name of the files of a request that arrives now, on the real clock, by which every process of the host started.
 */
export const arrivingNow = TestClock.withLive(
  Effect.map(Clock.currentTimeMillis, (now) => {
    return `${String.padStart(`${now}`, 15, '0')}-1`;
  }),
);

/**
 * A request another process left on the line: who held it, the process, and
 * the name of its files, those of the first arrival where none is given.
 */
interface LeftRequest {
  readonly holder: string;
  readonly name?: string;
  readonly process: number;
}

/**
 * Writes a file of a request on the line in a folder by hand, as another process would have left it.
 */
const leaveFile = (ending: string) => {
  return Effect.fnUntraced(function* (folder: string, { holder, name = FIRST_ARRIVAL, process }: LeftRequest) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const text = yield* encodeRecord({
      holder,
      process,
    });

    yield* fileSystem.makeDirectory(folder, {
      recursive: true,
    });
    yield* fileSystem.writeFileString(path.join(folder, String.concat(name, ending)), text);
  });
};

/**
 * Leaves the ticket of a request on the line in a folder.
 */
export const leaveTicket = leaveFile('.ticket');

/**
 * Leaves the permit of a request on the line in a folder.
 */
export const leavePermit = leaveFile('.permit');
