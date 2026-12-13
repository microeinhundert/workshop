import { Schema } from 'effect';

/**
 * The longest error type a report carries.
 */
export const MAX_WIDGET_NAME_LENGTH = 120;

/**
 * The longest stack a report carries, enough for the frames Sentry keeps of a stack.
 */
export const MAX_WIDGET_STACK_LENGTH = 16_384;

/**
 * Where the widget caught a failure: the cause its root effect failed with or Effect reported (`effect`), an error
 * thrown past every handler (`error`), or a promise rejected without a handler (`unhandledrejection`).
 */
export const WidgetFailureSourceSchema = Schema.Literals(['effect', 'error', 'unhandledrejection']);

/**
 * Where the widget caught a failure.
 */
export type WidgetFailureSource = typeof WidgetFailureSourceSchema.Type;

/**
 * A failure of the widget as it leaves the host's frame for the Worker: its error type (a class or tag name), where it
 * was caught and, when it has one, its stack with every occurrence of its message removed; never its message, which
 * may carry what the user typed or uploaded.
 */
export const WidgetFailureReportSchema = Schema.Struct({
  errorType: Schema.NonEmptyString.check(Schema.isMaxLength(MAX_WIDGET_NAME_LENGTH)),
  source: WidgetFailureSourceSchema,
  stack: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(MAX_WIDGET_STACK_LENGTH))),
});

/**
 * A failure of the widget as it leaves the host's frame.
 */
export type WidgetFailureReport = typeof WidgetFailureReportSchema.Type;

/**
 * What the Worker answers a widget failure report: that it received it.
 */
export const WidgetFailureReceiptSchema = Schema.Struct({
  received: Schema.Literal(true),
});
