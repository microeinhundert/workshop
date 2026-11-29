import { Logger } from 'effect';

/**
 * Writes the message and annotations of every log line to the console, where a test reads them back with
 * `TestConsole.logLines`.
 */
export const structuredLogs = Logger.layer([
  Logger.withConsoleLog(
    Logger.map(Logger.formatStructured, ({ annotations, message }) => {
      return {
        annotations,
        message,
      };
    }),
  ),
]);
