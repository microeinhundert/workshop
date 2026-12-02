import { gzippedSize } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { WidgetBudgetError } from '#src/app/vite/widget-budget-failures.ts';

/**
 * The size of a script, as built and as a server sends it gzipped.
 */
export interface ScriptSize {
  readonly gzipBytes: number;
  readonly rawBytes: number;
}

/**
 * The size of a script's UTF-8 text, raw and gzipped by the `GzipCompressor` in context; it fails with `GzipFailed`
 * when the text cannot be gzipped.
 */
export const scriptSize = Effect.fn('scriptSize')(function* (script: string) {
  const bytes = new TextEncoder().encode(script);
  const gzipBytes = yield* gzippedSize(bytes);

  const size: ScriptSize = {
    gzipBytes,
    rawBytes: bytes.byteLength,
  };

  return size;
});

/**
 * Measures the widget's script, prints its size beside the budget as the `widget_script_size` log, and fails with
 * `WidgetBudgetError` when it is larger than the budget raw or gzipped, or with `GzipFailed` when it cannot be gzipped.
 */
export const checkWidgetBudget = Effect.fn('checkWidgetBudget')(function* (script: string, budget: ScriptSize) {
  const size = yield* scriptSize(script);

  yield* Effect.logInfo('widget_script_size').pipe(
    Effect.annotateLogs({
      budgetGzipBytes: budget.gzipBytes,
      budgetRawBytes: budget.rawBytes,
      gzipBytes: size.gzipBytes,
      rawBytes: size.rawBytes,
    }),
  );

  if (size.rawBytes > budget.rawBytes || size.gzipBytes > budget.gzipBytes) {
    return yield* WidgetBudgetError.make({
      message: `The widget script is ${size.rawBytes} bytes (${size.gzipBytes} gzipped), over its budget of ${budget.rawBytes} (${budget.gzipBytes} gzipped)`,
    });
  }

  return size;
});
