import { Schema } from 'effect';

/**
 * The widget's script is larger than its budget; the message names the sizes and the budget.
 */
export class WidgetBudgetError extends Schema.TaggedError<
  WidgetBudgetError,
  {
    readonly brand: unique symbol;
  }
>()('WidgetBudgetError', {
  message: Schema.String,
}) {}
