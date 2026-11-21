import { Effect, Schema } from 'effect';
import { logger } from 'remix/middleware/logger';

import type { EffectBoundary } from '#src/app/http/effect-boundary.ts';

/**
 * The Remix logger's line format: a JSON object of the method, status and duration only, so no URL, path id or
 * query reaches the logs.
 */
const REQUEST_LOG_FORMAT = '{"durationMs":%duration,"method":"%method","status":%status}';

/**
 * The fields of one request log line written in {@link REQUEST_LOG_FORMAT}.
 */
const RequestLogLine = Schema.fromJsonString(
  Schema.Struct({
    durationMs: Schema.Finite,
    method: Schema.String,
    status: Schema.Finite,
  }),
);

/**
 * Decodes one request log line into its fields.
 */
const decodeRequestLogLine = Schema.decodeEffect(RequestLogLine);

/**
 * Logs one finished request as the `studio_request` entry annotated with the line's fields; a line that does not
 * decode is dropped rather than logged raw.
 */
const logRequest = Effect.fnUntraced(function* (line: string) {
  const fields = yield* decodeRequestLogLine(line);
  yield* Effect.logInfo('studio_request').pipe(Effect.annotateLogs(fields));
}, Effect.ignore());

/**
 * Remix's request logger, bridged to the application's Effect loggers: every request, including early rejections
 * and 404s, is logged as one structured entry.
 */
export const requestLog = (boundary: EffectBoundary) => {
  return logger({
    colors: false,
    format: REQUEST_LOG_FORMAT,
    log: (line) => {
      boundary.runSync(logRequest(line));
    },
  });
};
