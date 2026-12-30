export { type SentryBreadcrumbInput, withIsolationScope } from '#src/shared/lib/sentry-breadcrumbs.ts';

export { addBreadcrumb, captureCause, captureEvent, captureException, captureMessage, flush, type SentryEventInput } from '#src/shared/lib/sentry-capture.ts';

export { SentryClient, type SentryClientPort } from '#src/shared/lib/sentry-client.ts';

export { parseSentryDsn } from '#src/shared/lib/sentry-dsn.ts';

export type { SentryBreadcrumb, SentryEvent, SentryException, SentryLevel, SentryMechanism, SentryStackFrame, SentryUser } from '#src/shared/lib/sentry-event.ts';

export { InvalidSentryDsn } from '#src/shared/lib/sentry-failures.ts';

export { type SentryEventId, type SentryUserId, SentryUserIdSchema } from '#src/shared/lib/sentry-ids.ts';

export { layer, layerConfig } from '#src/shared/lib/sentry-layer.ts';

export type { SentryLog, SentryLogLevel } from '#src/shared/lib/sentry-log.ts';

export type { SentryEventHint, SentryOptions, SentrySamplingContext } from '#src/shared/lib/sentry-options.ts';

export { withContext, withExtra, withFingerprint, withLevel, withTags, withUser } from '#src/shared/lib/sentry-scope.ts';

export { stackFramesOf } from '#src/shared/lib/sentry-stack-frames.ts';

export { layerSwitch, SentrySwitch } from '#src/shared/lib/sentry-switch.ts';

export { SENTRY_OP_ATTRIBUTE } from '#src/shared/lib/sentry-trace-context.ts';

export { continueTrace, type SentryTraceHeaders, traceHeaders, withTracePropagation } from '#src/shared/lib/sentry-trace-propagation.ts';
