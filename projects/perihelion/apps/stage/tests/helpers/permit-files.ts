import { Effect, FileSystem, Path, Schema } from 'effect';

/**
 * A process id no process has: above the highest id the system gives.
 */
export const GONE_PROCESS = 2_147_483_646;

/**
 * Writes a ticket's record as a process on the line writes it.
 */
const encodeTicket = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      holder: Schema.String,
      process: Schema.Int,
    }),
  ),
);

/**
 * Writes a permit's record as a process on the line writes it.
 */
const encodePermit = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      holder: Schema.String,
      process: Schema.Int,
      ticket: Schema.String,
    }),
  ),
);

/**
 * The ticket another process left on the line in a folder, the first in order of arrival.
 */
export const LEFT_TICKET = '000000000000000-1.ticket';

/**
 * Writes a file of the line in a folder by hand, as another process would have left it.
 */
const leave = Effect.fnUntraced(function* (folder: string, name: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(folder, name), text);
});

/**
 * Leaves the ticket {@link LEFT_TICKET} of a holder and a process on the line in a folder.
 */
export const leaveTicket = Effect.fnUntraced(function* (folder: string, holder: string, process: number) {
  const text = yield* encodeTicket({
    holder,
    process,
  });

  yield* leave(folder, LEFT_TICKET, text);
});

/**
 * The record of the line's first permit held by a holder and a process, taken with {@link LEFT_TICKET}.
 */
export const permitText = (holder: string, process: number) => {
  return encodePermit({
    holder,
    process,
    ticket: LEFT_TICKET,
  });
};

/**
 * Leaves the line's first permit in a folder held by a holder and a process, taken with {@link LEFT_TICKET}.
 */
export const leavePermit = Effect.fnUntraced(function* (folder: string, holder: string, process: number) {
  const text = yield* permitText(holder, process);

  yield* leave(folder, 'permit-0', text);
});
