import { Array, Context, MutableRef, Option, Predicate, Tracer } from 'effect';

import type { DynamicSamplingContext } from '#src/shared/lib/sentry-dynamic-sampling-context.ts';

/**
 * The most child spans a transaction carries, as the official SDK caps them; a span ending beyond them is dropped.
 */
const MAX_CHILD_SPANS = 1000;

/**
 * What the spans of one transaction share: its name, how it was sampled, the sampling context a service before it
 * fixed, the children ended so far, none once the root has ended, and where the root goes then.
 */
interface SentryTransactionState {
  readonly children: MutableRef.MutableRef<Option.Option<readonly TransactionSpan[]>>;
  readonly incoming: Option.Option<DynamicSamplingContext>;
  readonly name: string;
  readonly onRootEnd: (root: TransactionSpan) => void;
  readonly sampleRand: number;
  readonly sampleRate: number;
}

/**
 * The sampling context a `baggage` header carried in, kept on the span that continues its trace.
 */
export const IncomingSamplingContext = Context.Reference<Option.Option<DynamicSamplingContext>>('@microeinhundert/sentry/shared/lib/sentry-span/IncomingSamplingContext', {
  defaultValue: Option.none,
});

/**
 * The sampling decision a `sentry-trace` header carried in, kept on the span that
 * continues its trace: `none` when the service before left the decision to this one.
 */
export const IncomingSampled = Context.Reference<Option.Option<boolean>>('@microeinhundert/sentry/shared/lib/sentry-span/IncomingSampled', {
  defaultValue: Option.none,
});

/**
 * What a span is built from, as a `Tracer` is handed it.
 */
type SpanOptions = ConstructorParameters<typeof Tracer.NativeSpan>[0];

/**
 * The key every span of a Sentry transaction carries, which tells it apart from the other spans of a fiber.
 */
const TRANSACTION_SPAN = Symbol.for('@microeinhundert/sentry/TransactionSpan');

/**
 * A span of a Sentry transaction: a child records itself on the transaction once it ends, and the root, once it ends,
 * sends the transaction with every child ended before it. An unsampled span records nothing, and neither does a child
 * that ends after the root, so work that outlives the span it began in never collects any.
 */
export class TransactionSpan extends Tracer.NativeSpan {
  readonly isRoot: boolean;

  readonly transaction: SentryTransactionState;

  readonly [TRANSACTION_SPAN] = true;

  /**
   * A span of a transaction, its root when `isRoot`.
   */
  constructor(options: SpanOptions, transaction: SentryTransactionState, isRoot: boolean) {
    super(options);
    this.transaction = transaction;
    this.isRoot = isRoot;
  }

  /**
   * Ends the span once: records a sampled child on its transaction, or sends the transaction when it is the root.
   */
  override end(endTime: bigint, exit: Parameters<Tracer.NativeSpan['end']>[1]) {
    if (Predicate.isTagged(this.status, 'Ended')) {
      return;
    }

    super.end(endTime, exit);

    if (!this.sampled) {
      return;
    }

    if (this.isRoot) {
      this.transaction.onRootEnd(this);
      MutableRef.set(this.transaction.children, Option.none());

      return;
    }

    MutableRef.update(
      this.transaction.children,
      Option.map((children) => {
        if (children.length >= MAX_CHILD_SPANS) {
          return children;
        }

        return Array.append(children, this);
      }),
    );
  }
}

/**
 * Whether a span is one of a Sentry transaction.
 */
export const isTransactionSpan = (span: Tracer.AnySpan): span is TransactionSpan => {
  return Predicate.hasProperty(span, TRANSACTION_SPAN);
};
