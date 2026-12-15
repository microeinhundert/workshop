import type { WorkerConfig } from '@cloudflare/vite-plugin';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Record } from 'effect';

import type { Environment } from '../../src/app/worker-environment.ts';

/**
 * The bindings of the {@link Environment}, which the hosting manifest declares and no `.env` sets.
 */
type Binding = 'BUCKET' | 'DB';

/**
 * Every setting of the {@link Environment}, in a table the compiler keeps exhaustive: a setting added to the
 * Environment fails the type check until it is listed here, and `vp dev` binds it with {@link WORKER_SECRETS}.
 */
export const WORKER_SETTINGS = LookupTable.make<Exclude<keyof Environment, Binding>, true>({
  CREDENTIAL_ENCRYPTION_KEY: true,
  FLICKR_API_KEY: true,
  FLICKR_KEY_USE_CONFIRMED: true,
  MIGRATION_TOKEN: true,
  OPENVERSE_CLIENT_ID: true,
  OPENVERSE_CLIENT_SECRET: true,
  SENTRY_DSN: true,
  SENTRY_ENVIRONMENT: true,
  STUDIO_ORIGIN: true,
  WIKIMEDIA_USER_AGENT: true,
});

/**
 * A secret binding of the Worker.
 */
interface SecretBinding {
  readonly type: 'secret';
}

/**
 * Every setting of the {@link Environment} as a secret binding, which the Cloudflare plugin fills from `.dev.vars`,
 * `.env` or the process environment and leaves out when none sets it.
 */
export const WORKER_SECRETS: NonNullable<WorkerConfig['env']> = Record.map(WORKER_SETTINGS.entries, () => {
  return {
    type: 'secret',
  } as const satisfies SecretBinding;
});
