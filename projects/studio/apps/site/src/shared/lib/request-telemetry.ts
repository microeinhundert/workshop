import { Context, Effect, Function, type Scope } from 'effect';

/**
 * The services that export one request's telemetry, built into the request's scope: a tracer, loggers and error
 * reporters that send what the request records to a telemetry backend, and drain it when the scope closes. The default
 * exports nothing; the platform provides the Sentry adapter (`src/shared/api/sentry-telemetry.ts`).
 */
export const RequestTelemetry = Context.Reference<Effect.Effect<Context.Context<never>, never, Scope.Scope>>('@microeinhundert/studio-site/shared/lib/request-telemetry/RequestTelemetry', {
  defaultValue: Function.constant(Effect.succeed(Context.empty())),
});
