import { noBareLayerProvide } from '#src/app/lint/no-bare-layer-provide.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'bareLayerProvide',
};

ruleTester.run('house/no-bare-layer-provide', noBareLayerProvide, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const withUploads = Effect.provide(uploadsLayer(attempts));",
      errors: [ERROR],
      name: 'a helper constant holding the data-last provide of a layer factory call',
    },
    {
      code: "import { Effect } from 'effect'; const withLayer = () => { return Effect.provide(layer); };",
      errors: [ERROR],
      name: 'a function returning the data-last provide of an identifier named layer',
    },
    {
      code: "import { Effect, Layer } from 'effect'; const withEmpty = Effect.provide(Layer.empty);",
      errors: [ERROR],
      name: 'a Layer call or member as the layer',
    },
    {
      code: "import { Effect } from 'effect'; const withTracker = Effect.provide(Tracker.layerNoDeps);",
      errors: [ERROR],
      name: 'a layerNoDeps member',
    },
    {
      code: "import { Effect as E } from 'effect'; const withTest = E.provide(Clock.layerTest);",
      errors: [ERROR],
      name: 'an aliased Effect import and a layerTest member',
    },
    {
      code: "import { Effect } from 'effect'; const provided = Effect.provide(program, appLayer);",
      errors: [ERROR],
      name: 'the data-first form with a layer ending in Layer, outside a run',
    },
  ],
  valid: [
    {
      code: "import { Effect } from 'effect'; const run = program.pipe(Effect.provide(layer));",
      name: 'a pipe step, which effecttsgo/strict-effect-provide reports',
    },
    {
      code: "import { Effect, pipe } from 'effect'; const run = pipe(program, Effect.provide(layer));",
      name: 'a step of the pipe function',
    },
    {
      code: "import { Effect } from 'effect'; const run = () => Effect.runPromise(Effect.provide(program, layer));",
      name: 'the data-first form handed to a run, an entry point',
    },
    {
      code: "import { Effect } from 'effect'; const run = () => NodeRuntime.runMain(Effect.provide(program, layer));",
      name: 'the data-first form handed to runMain',
    },
    {
      code: "import { Effect } from 'effect'; const withContext = Effect.provide(context);",
      name: 'a context, not a layer',
    },
    {
      code: "import { Effect } from 'other'; const withLayer = Effect.provide(layer);",
      name: 'an Effect that is not the package',
    },
    {
      code: "import { Effect } from 'effect'; const withMany = Effect.provide(program, [first, second]);",
      name: 'a second argument that is not a layer by its syntax',
    },
  ],
});
