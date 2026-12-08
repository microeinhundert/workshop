import { NodeServices } from '@effect/platform-node';
import { Effect, Layer, Stdio } from 'effect';

import { LayerUnbuilt, ValueUnread } from '#tests/helpers/json-printer-failures.ts';
import { printJson } from '#tooling/reference/json-printer.ts';

/**
 * The case the first argument names: `value`, `failure` or `layer-failure`.
 */
const printerCase = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  return args[0];
});

/**
 * The services, over a build that logs, as a service's `make` may, and fails in the `layer-failure` case.
 */
const PRINTER_LAYER = Layer.effectDiscard(
  Effect.gen(function* () {
    yield* Effect.logInfo('printer_layer_built');

    if ((yield* printerCase) !== 'layer-failure') {
      return;
    }

    return yield* LayerUnbuilt.make({
      message: 'the layer could not be built',
    });
  }),
).pipe(Layer.provideMerge(NodeServices.layer));

/**
 * The program: it logs, then fails in the `failure` case and answers `{ printed: true }` in any other.
 */
const program = Effect.gen(function* () {
  yield* Effect.logInfo('printer_value_read');

  if ((yield* printerCase) !== 'failure') {
    return {
      printed: true,
    };
  }

  return yield* ValueUnread.make({
    message: 'the value could not be read',
  });
});

/**
 * Runs the program of a case as the reference printer runs its own, for `json-printer.test.ts`, which reads what each
 * stream receives.
 */
printJson(program, PRINTER_LAYER);
