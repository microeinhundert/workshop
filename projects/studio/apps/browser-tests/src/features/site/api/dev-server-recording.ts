import { streamProcessLines } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Path, Schema } from 'effect';
import type { ChildProcess } from 'effect/process';

/**
 * What one dev server's entry holds: its process group (the id of the process that leads it) and the id of the run that
 * started it.
 */
export const DevServerEntrySchema = Schema.fromJsonString(
  Schema.Struct({
    group: Schema.Int,
    owner: Schema.Int,
  }),
);

/**
 * Where a dev server's entry on a port is written.
 */
interface EntryLocation {
  readonly folder: string;
  readonly port: number;
}

/**
 * Where the entry of the dev server a run started on a port is written.
 */
export interface OwnedEntryLocation extends EntryLocation {
  /**
   * The run that started the dev server.
   */
  readonly owner: number;
}

/**
 * The path of the entry of the dev server a run started on a port: named by both, so a run that fails to start on a
 * port another run is about to take never writes or removes the other's file.
 */
export const entryFile = ({ folder, owner, port }: OwnedEntryLocation) => {
  return Path.Path.use((path) => {
    return Effect.succeed(path.join(folder, `${port}-${owner}.json`));
  });
};

/**
 * Writes an entry as text.
 */
const encodeEntry = Schema.encodeEffect(DevServerEntrySchema);

/**
 * Records the dev server a run started: its process group (the id of the process the spawner started, which leads the
 * group of its own) and the run, so a run killed without a chance to clean up still leaves the means to reap the
 * server. The entry is written to a temporary file and moved into place, so a reader sees all of it or none; the folder
 * is made when it is missing.
 */
export const recordDevServer = Effect.fn('recordDevServer')(function* (location: OwnedEntryLocation, group: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = yield* entryFile(location);
  const temporary = path.join(location.folder, `.${location.port}.${location.owner}.tmp`);

  yield* fileSystem.makeDirectory(location.folder, {
    recursive: true,
  });

  const text = yield* encodeEntry({
    group,
    owner: location.owner,
  }).pipe(Effect.orDie);

  yield* fileSystem.writeFileString(temporary, text);

  yield* fileSystem.rename(temporary, file);
});

/**
 * Starts the dev server `command` and streams its lines (standard output and standard error), recording its process
 * group in the registry the moment it is spawned, before it prints anything: the entry is there while the server runs,
 * so a run killed at any point after the spawn leaves the means to reap it. A failure to record fails the start and
 * stops the server.
 */
export const recordedLines = (location: OwnedEntryLocation, command: ChildProcess.StandardCommand) => {
  return streamProcessLines(command, (pid) => {
    return recordDevServer(location, pid);
  });
};
