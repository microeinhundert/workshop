import { Array, Context, Effect, type Fiber, Function, Option, pipe, Predicate, String, Tracer } from 'effect';
import { Headers, HttpClient, HttpClientRequest } from 'effect/http';

import { baggageOf, dynamicSamplingContextOfBaggage } from '#src/shared/lib/dynamic-sampling-context.ts';
import { SentryClient, type SentryClientPort } from '#src/shared/lib/sentry-client.ts';
import { IncomingSampled, IncomingSamplingContext } from '#src/shared/lib/sentry-span.ts';
import { BAGGAGE_HEADER, parseSentryTrace, SENTRY_TRACE_HEADER, sentryTraceOf } from '#src/shared/lib/sentry-trace-header.ts';

/**
 * The headers that carry the current trace to the next service.
 */
export interface SentryTraceHeaders {
  readonly baggage: Option.Option<string>;
  readonly sentryTrace: string;
}

/**
 * The span a request's `sentry-trace` and `baggage` headers continue, when its `sentry-trace` header is well formed.
 */
const incomingSpanOf = (headers: Headers.Headers) => {
  return pipe(
    Headers.get(headers, SENTRY_TRACE_HEADER),
    Option.flatMap(parseSentryTrace),
    Option.map((trace) => {
      return Tracer.externalSpan({
        annotations: pipe(Context.make(IncomingSampled, trace.sampled), Context.add(IncomingSamplingContext, Option.flatMap(Headers.get(headers, BAGGAGE_HEADER), dynamicSamplingContextOfBaggage))),
        sampled: Option.getOrElse(trace.sampled, Function.constTrue),
        spanId: trace.spanId,
        traceId: trace.traceId,
      });
    }),
  );
};

/**
 * Runs an effect in the trace a request's `sentry-trace` and `baggage` headers carry in, so its spans join the
 * caller's trace and keep its sampling decision; without a well formed `sentry-trace` header the effect starts its own
 * trace.
 */
export const continueTrace = (headers: Headers.Headers) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    const parent = incomingSpanOf(headers);

    if (Option.isNone(parent)) {
      return effect;
    }

    return Effect.withParentSpan(effect, parent.value);
  };
};

/**
 * The headers that carry a fiber's span's trace to the next service: `none` outside any span.
 */
const traceHeadersOf = (client: SentryClientPort, fiber: Fiber.Fiber<unknown, unknown>) => {
  return Option.map(Context.getOption(fiber.context, Tracer.ParentSpan), (span): SentryTraceHeaders => {
    return {
      baggage: Option.liftPredicate(baggageOf(client.samplingContextOf(span)), String.isNonEmpty),
      sentryTrace: sentryTraceOf(span),
    };
  });
};

/**
 * The headers that carry the current span's trace to the next service: `none` without a client or outside any span.
 */
export const traceHeaders: Effect.Effect<Option.Option<SentryTraceHeaders>> = Effect.flatMap(Effect.serviceOption(SentryClient), (client) => {
  return Effect.withFiber((fiber) => {
    return Effect.succeed(
      Option.flatMap(client, (sentry) => {
        return traceHeadersOf(sentry, fiber);
      }),
    );
  });
});

/**
 * Whether a URL holds a target string or matches a target pattern.
 */
const matchesTarget = (url: string, target: RegExp | string) => {
  if (Predicate.isString(target)) {
    return pipe(url, String.includes(target));
  }

  return target.test(url);
};

/**
 * Whether a request's URL is one to carry the trace to: every URL without targets, else one that holds a target
 * string or matches a target pattern.
 */
export const isPropagationTarget = (url: string, targets: Option.Option<readonly (RegExp | string)[]>) => {
  if (Option.isNone(targets)) {
    return true;
  }

  return Array.some(targets.value, (target) => {
    return matchesTarget(url, target);
  });
};

/**
 * The request with the current trace's headers added, when its URL is a propagation target.
 */
const withTraceHeaders = (request: HttpClientRequest.HttpClientRequest) => {
  return Effect.flatMap(Effect.serviceOption(SentryClient), (client) => {
    if (Option.isNone(client) || !isPropagationTarget(request.url, client.value.options.tracePropagationTargets)) {
      return Effect.succeed(request);
    }

    return Effect.map(traceHeaders, (headers) => {
      if (Option.isNone(headers)) {
        return request;
      }

      const withTrace = HttpClientRequest.setHeader(request, SENTRY_TRACE_HEADER, headers.value.sentryTrace);

      return Option.match(headers.value.baggage, {
        onNone: Function.constant(withTrace),
        onSome: (baggage) => {
          return HttpClientRequest.setHeader(withTrace, BAGGAGE_HEADER, baggage);
        },
      });
    });
  });
};

/**
 * A client that sends the current trace's `sentry-trace` and `baggage` headers with every request to a propagation
 * target, so the services it calls continue the trace.
 */
export const withTracePropagation = <Failure, Requirements>(client: HttpClient.HttpClient.With<Failure, Requirements>) => {
  return HttpClient.mapRequestEffect(client, withTraceHeaders);
};
