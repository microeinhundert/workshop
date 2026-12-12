import { LookupTable } from '@microeinhundert/effect-kit';
import type { LogLevel } from 'effect';

import type { SentryLevel } from '#src/shared/lib/sentry-event.ts';
import type { SentryLogLevel } from '#src/shared/lib/sentry-log.ts';

/**
 * The event level of each severity an error reports with.
 */
export const EVENT_LEVELS_BY_SEVERITY = LookupTable.make<LogLevel.Severity, SentryLevel>({
  Debug: 'debug',
  Error: 'error',
  Fatal: 'fatal',
  Info: 'info',
  Trace: 'debug',
  Warn: 'warning',
});

/**
 * The breadcrumb level of each log level; `All` and `None`, which no log is written at, read as `info`.
 */
export const EVENT_LEVELS_BY_LOG_LEVEL = LookupTable.make<LogLevel.LogLevel, SentryLevel>({
  ...EVENT_LEVELS_BY_SEVERITY.entries,
  All: 'info',
  None: 'info',
});

/**
 * The Sentry log level of each log level; `All` and `None`, which no log is written at, read as `info`.
 */
export const LOG_LEVELS_BY_LOG_LEVEL = LookupTable.make<LogLevel.LogLevel, SentryLogLevel>({
  All: 'info',
  Debug: 'debug',
  Error: 'error',
  Fatal: 'fatal',
  Info: 'info',
  None: 'info',
  Trace: 'trace',
  Warn: 'warn',
});
