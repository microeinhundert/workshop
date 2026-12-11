import { NodeRuntime } from '@effect/platform-node';
import { Console, Effect, Layer, References, Schema } from 'effect';

import { withFailureReport, withLayerFailureReport } from '#src/app/cli/failure-report.ts';

/**
 * Every log written on standard error, both while the layer is built and while the program runs.
 */
const LOGS_ON_STANDARD_ERROR = Layer.succeed(References.LogToStderr, true);

/**
 * Writes a JSON value as text indented by two spaces.
 */
const encodeIndentedJson = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Unknown, {
    space: 2,
  }),
);

/**
 * Runs the program over the layer as a Node entry point whose standard output is a protocol: it prints the program's
 * value as JSON there and nothing else, since its caller decodes it. Every log goes to standard error
 * (`References.LogToStderr`), the layer's build included, and so does the cause of a failure or defect of the program
 * (`withFailureReport`) or of the layer (`withLayerFailureReport`), which `runMain`, with its own report disabled,
 * would otherwise log on standard output; the process ends with 1 after one. A kit's reference printer
 * (`tooling/reference/print-reference.ts`) runs its reference model with it, for the docs' generator to decode.
 */
export const printJson = <Value, Failure, Services, LayerFailure>(program: Effect.Effect<Value, Failure, Services>, layer: Layer.Layer<Services, LayerFailure>) => {
  Effect.gen(function* () {
    const value = yield* program;
    const text = yield* encodeIndentedJson(value);

    yield* Console.log(text);
  }).pipe(
    withFailureReport,
    Effect.provide(layer.pipe(withLayerFailureReport, Layer.provideMerge(LOGS_ON_STANDARD_ERROR))),
    NodeRuntime.runMain({
      disableErrorReporting: true,
    }),
  );
};
