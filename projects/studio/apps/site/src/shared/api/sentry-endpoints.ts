import type { SentryProject } from '#src/shared/api/sentry-dsn.ts';

/**
 * The name the Site gives itself to Sentry, in its envelopes' auth header and as its telemetry's service name.
 */
export const SENTRY_CLIENT_NAME = 'studio-site';

/**
 * The URL of a project's OTLP/HTTP endpoint for one signal.
 */
export const otlpUrl = (project: SentryProject, signal: 'logs' | 'traces') => {
  return `${project.origin}/api/${project.projectId}/integration/otlp/v1/${signal}`;
};

/**
 * The headers that authenticate an OTLP export with the project's public key.
 */
export const otlpHeaders = (project: SentryProject) => {
  return {
    'x-sentry-auth': `sentry sentry_key=${project.publicKey}`,
  };
};

/**
 * The URL of a project's envelope endpoint, which takes error events.
 */
export const envelopeUrl = (project: SentryProject) => {
  return `${project.origin}/api/${project.projectId}/envelope/`;
};

/**
 * The headers that authenticate an envelope with the project's public key and name the Site as its client.
 */
export const envelopeHeaders = (project: SentryProject) => {
  return {
    'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${project.publicKey}, sentry_client=${SENTRY_CLIENT_NAME}`,
  };
};
