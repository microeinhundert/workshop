import { Cause, Effect, ErrorReporter, FileSystem, Function, Layer, Logger, Path } from 'effect';

import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * Writes what the Launcher logs to `launcher.log` in its folder, from its start on: an app that
 * is opened from the dock has no terminal to print to. The log of the run before is kept beside
 * it, and none older: after a newer build did not work, that is what the build said of it.
 */
const fileLogger = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;
  const log = path.join(launcherFolder, 'launcher.log');

  yield* fileSystem.makeDirectory(launcherFolder, {
    recursive: true,
  });

  const telling = yield* fileSystem.rename(log, path.join(launcherFolder, 'launcher.previous.log')).pipe(
    // The first run has none before it.
    Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.void)),
    // One that cannot be kept makes room for this run's, which matters more and says so.
    Effect.match({
      onFailure: ({ reason }) => {
        return Effect.logWarning('previous_log_unkept').pipe(Effect.annotateLogs('reason', reason._tag));
      },
      onSuccess: Function.constant(Effect.void),
    }),
  );

  const logger = yield* Logger.toFile(Logger.formatLogFmt, log, {
    flag: 'w',
  });

  // The Launcher's own loggers are in place only once this one is made.
  yield* Effect.withLogger(telling, logger);

  return logger;
});

/**
 * Logs each error the Launcher reports, with its cause: a crash of an answer, a route's or a file's, of which the page
 * is told no more than that there was one, a crash of the work in the background, and a Stage that never got ready.
 */
const LOG_REPORTER = ErrorReporter.make(({ error, fiber }) => {
  const logged = Effect.logError('launcher_error_reported').pipe(Effect.annotateLogs('cause', Cause.pretty(Cause.fail(error))));

  Effect.runForkWith(fiber.context)(logged);
});

/**
 * Where the Launcher leaves a trace of what went wrong: its log, and in it every error it reports. A folder that cannot
 * be written to is no reason not to open: the Launcher then says so on its page, and logs to the terminal alone.
 */
export const launcherLogLayer = Logger.layer([fileLogger], {
  mergeWithExisting: true,
}).pipe(Layer.catchTag('PlatformError', Function.constant(Layer.empty)), Layer.merge(ErrorReporter.layer([LOG_REPORTER])));
