import { Context, Function, Match, MutableRef, Number, Option, type Random, Struct, Tracer } from 'effect';

import type { DynamicSamplingContext } from '#src/shared/lib/dynamic-sampling-context.ts';
import type { SentrySamplingContext } from '#src/shared/lib/sentry-options.ts';
import { isSampledBy } from '#src/shared/lib/sentry-random.ts';
import { IncomingSampled, IncomingSamplingContext, isTransactionSpan, TransactionSpan } from '#src/shared/lib/sentry-span.ts';

/**
 * The decision of the span a new transaction continues: a header's own decision for a continued trace, which may be
 * deferred, the parent's for any other span, and none without a parent.
 */
const parentSampledOf = (parent: Option.Option<Tracer.AnySpan>): Option.Option<boolean> => {
  return Option.flatMap(
    parent,
    Match.type<Tracer.AnySpan>().pipe(
      Match.tag('ExternalSpan', (external) => {
        return Context.get(external.annotations, IncomingSampled);
      }),
      Match.tag('Span', (span) => {
        return Option.some(span.sampled);
      }),
      Match.exhaustive,
    ),
  );
};

/**
 * The sampling context a service before it fixed, carried by the external span a new transaction continues.
 */
const incomingOf = (parent: Option.Option<Tracer.AnySpan>): Option.Option<DynamicSamplingContext> => {
  return Option.flatMap(
    parent,
    Match.type<Tracer.AnySpan>().pipe(
      Match.tag('ExternalSpan', (external) => {
        return Context.get(external.annotations, IncomingSamplingContext);
      }),
      Match.tag('Span', Function.constant(Option.none<DynamicSamplingContext>())),
      Match.exhaustive,
    ),
  );
};

/**
 * What a tracer samples new traces with and where it sends a transaction once its root ends.
 */
export interface SentryTracerOptions {
  readonly onTransactionEnd: (root: TransactionSpan) => void;
  readonly random: Random.Random;
  readonly tracesSampler: (context: SentrySamplingContext) => number;
}

/**
 * What a span is built from, as a `Tracer` is handed it.
 */
type SpanOptions = Parameters<Tracer.Tracer['span']>[0];

/**
 * A draw in `[0, 1)` from the sampling context a service before it fixed, when it names a valid one.
 */
const incomingSampleRandOf = (incoming: Option.Option<DynamicSamplingContext>) => {
  return incoming.pipe(
    Option.flatMap((context) => {
      return Option.fromUndefinedOr(context.sampleRand);
    }),
    Option.flatMap(Number.parse),
    Option.filter(Number.isGreaterThanOrEqualTo(0)),
    Option.filter(Number.isLessThan(1)),
  );
};

/**
 * Starts a transaction with a span as its root, sampled as the trace it continues decided or by the sampler.
 */
const startTransaction = (options: SentryTracerOptions, spanOptions: SpanOptions) => {
  const incoming = incomingOf(spanOptions.parent);

  const parentSampled = parentSampledOf(spanOptions.parent);

  const sampleRand = Option.getOrElse(incomingSampleRandOf(incoming), () => {
    return options.random.nextDoubleUnsafe();
  });

  const sampleRate = options.tracesSampler({
    name: spanOptions.name,
    parentSampled,
  });

  const sampled =
    spanOptions.sampled &&
    Option.getOrElse(parentSampled, () => {
      return isSampledBy(sampleRand, sampleRate);
    });

  return new TransactionSpan(
    Struct.assign(spanOptions, {
      sampled,
    }),
    {
      children: MutableRef.make<readonly TransactionSpan[]>([]),
      incoming,
      name: spanOptions.name,
      onRootEnd: options.onTransactionEnd,
      sampleRand,
      sampleRate,
    },
    true,
  );
};

/**
 * A tracer whose spans form Sentry transactions: a span under a transaction's span joins it, and any other starts one,
 * continuing the trace of an external parent. A new trace is sampled by the sampler, from the draw its incoming
 * sampling context names or a fresh one; a continued trace keeps its parent's decision, and a span asked unsampled
 * stays so.
 */
export const makeSentryTracer = (options: SentryTracerOptions) => {
  return Tracer.make({
    /**
     * Joins the transaction of a parent span, else starts one.
     */
    span(spanOptions) {
      const parent = Option.filter(spanOptions.parent, isTransactionSpan);

      if (Option.isSome(parent)) {
        return new TransactionSpan(spanOptions, parent.value.transaction, false);
      }

      return startTransaction(options, spanOptions);
    },
  });
};
