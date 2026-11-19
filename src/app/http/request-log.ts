import { Effect, Schema } from 'effect';
import { logger } from 'remix/middleware/logger';

import type { EffectBoundary } from '@/app/http/effect-boundary';

/**
 * The Remix logger's line format: a JSON object of the method, status and duration only, so no URL, path id or
 * query reaches the logs.
 */
const REQUEST_LOG_FORMAT = '{"duration_ms":%duration,"method":"%method","status":%status}';

/**
 * The fields of one request log line written in {@link REQUEST_LOG_FORMAT}.
 */
const RequestLogLine = Schema.fromJsonString(Schema.Struct({ duration_ms: Schema.Finite, method: Schema.String, status: Schema.Finite }));

/**
 * Logs one finished request as the `studio_request` entry annotated with the line's fields; a line that does not
 * decode is dropped rather than logged raw.
 */
const logRequest = (line: string) => {
  return Effect.gen(function* () {
    const fields = yield* Schema.decodeEffect(RequestLogLine)(line);
    yield* Effect.logInfo('studio_request').pipe(Effect.annotateLogs(fields));
  }).pipe(Effect.ignore);
};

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
