import { ErrorReporter, type LogLevel, Schema } from 'effect';

/**
 * A failure the tests capture.
 */
export class PaymentDeclined extends Schema.TaggedError<
  PaymentDeclined,
  {
    readonly brand: unique symbol;
  }
>()('PaymentDeclined', {}) {}

/**
 * A failure whose class asks for the warning severity.
 */
export class QuotaReached extends Schema.TaggedError<
  QuotaReached,
  {
    readonly brand: unique symbol;
  }
>()('QuotaReached', {}) {
  /**
   * The severity the failure asks to be reported with.
   */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return 'Warn';
  }
}

/**
 * A failure whose class asks to be reported as information.
 */
export class RetryPlanned extends Schema.TaggedError<
  RetryPlanned,
  {
    readonly brand: unique symbol;
  }
>()('RetryPlanned', {}) {
  /**
   * The severity the failure asks to be reported with.
   */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return 'Info';
  }
}
