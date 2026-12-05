import { Effect, Stream } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * Starts a command and streams the lines of its standard output and standard error as they are written, for as long as
 * the stream runs: the process is scoped to the stream, so ending or interrupting the stream stops it. Before the first
 * line is read, `onSpawn` is run with the id of the started process, which is also the id of the group it leads (the
 * spawner starts a command as the leader of its own group on every platform but Windows), so a caller that must record
 * the process or its group does so while it runs, not once it has ended (`runProcess` returns the id only then). A
 * failure of `onSpawn` fails the stream and stops the process. It reads the exit status of no process; use `runProcess`
 * where its exit code matters.
 */
export const streamProcessLines = <Failure, Requirements>(command: ChildProcess.Command, onSpawn: (pid: ChildProcessSpawner.ProcessId) => Effect.Effect<void, Failure, Requirements>) => {
  return Stream.unwrap(
    Effect.gen(function* () {
      const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const handle = yield* childProcessSpawner.spawn(command);

      yield* onSpawn(handle.pid);

      return handle.all.pipe(Stream.decodeText, Stream.splitLines);
    }),
  );
};
