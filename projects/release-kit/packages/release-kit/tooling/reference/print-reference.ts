import { NodeRuntime } from '@effect/platform-node';
import { Console, Effect, Schema } from 'effect';

import { REFERENCE_LAYER } from './reference-layer.ts';
import { referenceModel } from './reference-model.ts';

/**
 * Writes a JSON value as text indented by two spaces.
 */
const encodeIndentedJson = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Unknown, {
    space: 2,
  }),
);

/**
 * Prints the reference release-kit's docs generate their reference pages from as JSON on standard output: their
 * generator runs `node tooling/reference/print-reference.ts` in this package and decodes what it prints. It runs the
 * sources, never the bundle, so it adds nothing to the published package.
 */
Effect.gen(function* () {
  const reference = yield* referenceModel;
  const text = yield* encodeIndentedJson(reference);

  yield* Console.log(text);
}).pipe(Effect.provide(REFERENCE_LAYER), NodeRuntime.runMain());
