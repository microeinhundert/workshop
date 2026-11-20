import { type Context, Effect, type Layer, type ManagedRuntime } from 'effect';

import type { applicationLayer } from '@/app/application-layer';
import type { EffectBoundary } from '@/app/http/effect-boundary';
import type { UserData } from '@/app/lib/user-data';

/**
 * The application runtime one isolate builds once.
 */
type StudioRuntime = ManagedRuntime.ManagedRuntime<Layer.Success<ReturnType<typeof applicationLayer>>, Layer.Error<ReturnType<typeof applicationLayer>>>;

/**
 * The services one request brings to the application: its user data opener and, as a reference with a default,
 * its configuration provider.
 */
type RequestContext = Context.Context<UserData>;

/**
 * How the Remix actions of one request run Effect programs: on the isolate's runtime, with the request's services.
 */
export const requestBoundary = (runtime: StudioRuntime, requestContext: RequestContext): EffectBoundary => {
  return {
    run: (program, signal) => {
      return runtime.runPromise(program.pipe(Effect.provideContext(requestContext)), { signal });
    },
    runSync: (effect) => {
      runtime.runSync(effect.pipe(Effect.provideContext(requestContext)));
    },
  };
};
