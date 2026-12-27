import type { Option, Redacted } from 'effect';

/**
 * Where the reports go: those of the Launcher and those of the Stage, each none where the build has no address for it.
 */
export interface SentryAddresses {
  readonly launcher: Option.Option<Redacted.Redacted>;
  readonly stage: Option.Option<Redacted.Redacted>;
}
