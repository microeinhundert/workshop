import { type Context, Effect, type ManagedRuntime } from 'effect';

import type { EffectBoundary } from '#src/app/http/effect-boundary.ts';
import type { RequestServices } from '#src/app/lib/studio-requirements.ts';
import type { UserData } from '#src/app/lib/user-data.ts';
import type { SchemaMigrations } from '#src/shared/model/schema-migrations.ts';

/**
 * The application runtime one isolate builds once, as far as a request uses it: every request service but the
 * request's own user data opener and schema migrations. Its construction failure surfaces when the runtime is built, not here.
 */
type StudioRuntime = ManagedRuntime.ManagedRuntime<Exclude<RequestServices, SchemaMigrations | UserData>, unknown>;

/**
 * The services one request brings to the application: its user data opener and schema migrations and, as a
 * reference with a default, its configuration provider.
 */
type RequestContext = Context.Context<SchemaMigrations | UserData>;

/**
 * How the Remix actions of one request run Effect programs: on the isolate's runtime, with the request's services.
 */
export const requestBoundary = (runtime: StudioRuntime, requestContext: RequestContext): EffectBoundary => {
  return {
    run: (program, signal) => {
      return runtime.runPromise(program.pipe(Effect.provideContext(requestContext)), {
        signal,
      });
    },
    runSync: (effect) => {
      runtime.runSync(effect.pipe(Effect.provideContext(requestContext)));
    },
  };
};
