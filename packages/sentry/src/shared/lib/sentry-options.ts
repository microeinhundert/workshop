import { type Cause, Duration, Function, type LogLevel, Option, pipe, Predicate, type Redacted } from 'effect';

import type { OwnWords } from '#src/shared/lib/own-words.ts';
import type { SentryBreadcrumb, SentryEvent } from '#src/shared/lib/sentry-event.ts';
import type { SentryLog } from '#src/shared/lib/sentry-log.ts';
import type { SentryScrub } from '#src/shared/lib/sentry-scrub.ts';
import { SENTRY_SDK, type SentrySdk } from '#src/shared/lib/sentry-sdk.ts';

/**
 * What an event was captured from, for `beforeSend` to decide on: the cause, the error Effect makes of it and the
 * severity its class asks for, each absent for a message.
 */
export interface SentryEventHint {
  readonly cause: Option.Option<Cause.Cause<unknown>>;
  readonly error: Option.Option<Error>;
  readonly severity: Option.Option<LogLevel.Severity>;
}

/**
 * What a new trace is sampled by: the name of its root span and whether a service before it sampled it.
 */
export interface SentrySamplingContext {
  readonly name: string;
  readonly parentSampled: Option.Option<boolean>;
}

/**
 * Where to send and what to keep, as the official SDK's `init` options name them; every callback answers `none` to
 * drop what it is given.
 */
export interface SentryOptions {
  readonly beforeBreadcrumb?: (breadcrumb: SentryBreadcrumb) => Option.Option<SentryBreadcrumb>;
  readonly beforeSend?: (event: SentryEvent, hint: SentryEventHint) => Option.Option<SentryEvent>;
  readonly beforeSendLog?: (log: SentryLog) => Option.Option<SentryLog>;
  readonly beforeSendTransaction?: (event: SentryEvent) => Option.Option<SentryEvent>;
  readonly dsn: Redacted.Redacted;
  readonly enableLogs?: boolean;
  readonly environment?: string;
  readonly maxBreadcrumbs?: number;
  readonly release?: string;
  readonly sampleRate?: number;
  readonly scrub?: SentryScrub;
  readonly sdk?: SentrySdk;
  readonly serverName?: string;
  readonly shutdownTimeout?: Duration.Duration;
  readonly tags?: OwnWords;
  readonly tracePropagationTargets?: readonly (RegExp | string)[];
  readonly tracesSampler?: (context: SentrySamplingContext) => number;
  readonly tracesSampleRate?: number;
}

/**
 * The options with every default filled in.
 */
export interface ResolvedSentryOptions {
  readonly beforeBreadcrumb: (breadcrumb: SentryBreadcrumb) => Option.Option<SentryBreadcrumb>;
  readonly beforeSend: (event: SentryEvent, hint: SentryEventHint) => Option.Option<SentryEvent>;
  readonly beforeSendLog: (log: SentryLog) => Option.Option<SentryLog>;
  readonly beforeSendTransaction: (event: SentryEvent) => Option.Option<SentryEvent>;
  readonly enableLogs: boolean;
  readonly environment: Option.Option<string>;
  readonly maxBreadcrumbs: number;
  readonly release: Option.Option<string>;
  readonly sampleRate: number;
  readonly scrub: SentryScrub;
  readonly sdk: SentrySdk;
  readonly serverName: Option.Option<string>;
  readonly shutdownTimeout: Duration.Duration;
  readonly tags: OwnWords;
  readonly tracePropagationTargets: Option.Option<readonly (RegExp | string)[]>;
  readonly tracesSampler: (context: SentrySamplingContext) => number;
}

/**
 * How many breadcrumbs an event carries at most, as the official SDK keeps.
 */
const DEFAULT_MAX_BREADCRUMBS = 100;

/**
 * How long closing the layer waits for the envelopes still being sent.
 */
const DEFAULT_SHUTDOWN_TIMEOUT = Duration.seconds(2);

/**
 * The sampler of the options: `tracesSampler`, else `tracesSampleRate` for every trace, else none sampled.
 */
const tracesSamplerOf = (options: SentryOptions) => {
  if (Predicate.isNotUndefined(options.tracesSampler)) {
    return options.tracesSampler;
  }

  return Function.constant(options.tracesSampleRate ?? 0);
};

/**
 * The options with the official SDK's defaults: every error sent, no trace sampled, no logs, 100 breadcrumbs, trace
 * headers on every request of a propagating client, and the callbacks keeping what they are given.
 */
export const resolveSentryOptions = (options: SentryOptions): ResolvedSentryOptions => {
  return {
    beforeBreadcrumb: options.beforeBreadcrumb ?? Option.some,
    beforeSend: options.beforeSend ?? Option.some,
    beforeSendLog: options.beforeSendLog ?? Option.some,
    beforeSendTransaction: options.beforeSendTransaction ?? Option.some,
    enableLogs: options.enableLogs ?? false,
    environment: Option.fromUndefinedOr(options.environment),
    maxBreadcrumbs: options.maxBreadcrumbs ?? DEFAULT_MAX_BREADCRUMBS,
    release: Option.fromUndefinedOr(options.release),
    sampleRate: options.sampleRate ?? 1,
    scrub: pipe(Option.fromUndefinedOr(options.scrub), Option.getOrElse(Function.constant(Function.identity<string>))),
    sdk: options.sdk ?? SENTRY_SDK,
    serverName: Option.fromUndefinedOr(options.serverName),
    shutdownTimeout: options.shutdownTimeout ?? DEFAULT_SHUTDOWN_TIMEOUT,
    tags: pipe(Option.fromUndefinedOr(options.tags), Option.getOrElse(Function.constant<OwnWords>({}))),
    tracePropagationTargets: Option.fromUndefinedOr(options.tracePropagationTargets),
    tracesSampler: tracesSamplerOf(options),
  };
};
