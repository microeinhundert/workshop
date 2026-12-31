import { NodeServices } from '@effect/platform-node';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Context, Effect, Layer } from 'effect';

import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * A folder the command `examples` wrote its Shows into, once for all tests of a
 * file: making their sounds takes about a second, and far longer on a busy machine.
 */
export class WrittenExamples extends Context.Service<WrittenExamples>()('@microeinhundert/perihelion-stage-cli/tests/helpers/written-examples/WrittenExamples', {
  make: Effect.gen(function* () {
    const outside = yield* temporaryDirectory({});
    // The command makes the folder itself.
    const folder = `${outside}/shows`;

    yield* runStage(['examples', folder]);

    return {
      folder,
    };
  }),
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);

  static readonly layer = this.layerNoDeps.pipe(Layer.provideMerge(NodeServices.layer));
}
