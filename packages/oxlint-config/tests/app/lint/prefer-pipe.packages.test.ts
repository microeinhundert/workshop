import { preferPipe } from '#src/app/lint/prefer-pipe.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a `dual` helper wrapped around a `pipe` reports.
 */
const PIPED = {
  messageId: 'pipedSubject',
};

ruleTester.run('studio/prefer-pipe, helpers reviewed by hand and of the other Effect packages', preferPipe, {
  invalid: [
    {
      code: "import { Effect } from 'effect';\nEffect.withSpan(x.pipe(f), 'name');",
      errors: [PIPED],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.withSpan(x.pipe(f), `name`);",
      errors: [PIPED],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.replicateEffect(x.pipe(f), 3);",
      errors: [PIPED],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.catchTag(x.pipe(f), ['NotFound', 'Missing'], recover);",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.catchTags(pipe(task, Effect.map(f)), { NotFound: recover });",
      errors: [PIPED],
    },
    {
      code: "import { Layer, pipe } from 'effect';\nLayer.withSpan(pipe(layer, Layer.provide(other)), 'database');",
      errors: [PIPED],
    },
    {
      code: "import { NodeRuntime } from '@effect/platform-node';\nimport { pipe } from 'effect';\nNodeRuntime.runMain(pipe(program, Effect.provide(layer)));",
      errors: [PIPED],
    },
    {
      code: "import { NodeRuntime } from '@effect/platform-node';\nimport { pipe } from 'effect';\nNodeRuntime.runMain(pipe(program, Effect.provide(layer)), { disableErrorReporting: true });",
      errors: [PIPED],
    },
    {
      code: "import * as Node from '@effect/platform-node';\nNode.NodeRuntime.runMain(program.pipe(Effect.provide(layer)));",
      errors: [PIPED],
    },
    {
      code: "import { Command } from '@effect/ui';\nCommand.map(Command.make('save').pipe(Command.as(1)), f);",
      errors: [PIPED],
    },
    {
      code: "import { Command } from '@effect/ui';\nimport { pipe } from 'effect';\nCommand.as(pipe(command, Command.map(f)), 1);",
      errors: [PIPED],
    },
    {
      code: "import { UiStruct } from '@effect/ui';\nimport { pipe } from 'effect';\nUiStruct.evolve(pipe(state, UiStruct.evolve(a)), b);",
      errors: [PIPED],
    },
    {
      code: "import { Mount } from '@effect/ui';\nimport { pipe } from 'effect';\nMount.map(pipe(mount, Mount.map(a)), b);",
      errors: [PIPED],
    },
  ],
  valid: [
    "import { Effect, pipe } from 'effect';\nEffect.forkIn(pipe(context, Context.get(Scope.Scope)), scope);",
    "import { Effect, pipe } from 'effect';\nEffect.withSpan(pipe(prefix, String.concat('.load')));",
    "import { Effect, pipe } from 'effect';\nEffect.withSpan(pipe(prefix, String.concat('.load')), { attributes });",
    "import { Effect, pipe } from 'effect';\nEffect.replicateEffect(pipe(n, Number.increment));",
    "import { Effect, pipe } from 'effect';\nEffect.replicateEffect(pipe(n, Number.increment), { concurrency: 2 });",
    "import { Effect, pipe } from 'effect';\nEffect.catchTag(pipe(tag, String.toUpperCase), recover);",
    "import { Effect, pipe } from 'effect';\nEffect.forkIn(pipe(context, Context.get(Scope.Scope)), { startImmediately: true });",
    "import { HttpClientRequest } from 'effect/http';\nimport { Array, pipe } from 'effect';\nHttpClientRequest.bodyText(pipe(parts, Array.join('\\n')));",
    "import { HttpClientRequest } from 'effect/http';\nimport { Array, pipe } from 'effect';\nHttpClientRequest.bodyText(pipe(parts, Array.join('\\n')), 'text/plain');",
    "import { Effect, pipe } from 'effect';\nEffect.flatMap(pipe(xs, Array.map(f)));",
    "import { Effect, pipe } from 'effect';\nEffect.catchTags({ NotFound: pipe(xs, recover) });",
    "import { Layer, pipe } from 'effect';\nLayer.withSpan('database', { attributes: pipe(xs, toAttributes) });",
    "import { NodeRuntime } from '@effect/platform-node';\nNodeRuntime.runMain({ disableErrorReporting: true });",
    "import { NodeRuntime } from '@effect/platform-node';\nprogram.pipe(Effect.provide(layer), NodeRuntime.runMain());",
    "import { NodeRuntime } from '@effect/platform-node';\nprogram.pipe(Effect.provide(layer), NodeRuntime.runMain({ disableErrorReporting: true }));",
    "import { NodeRuntime } from '@effect/platform-node';\nNodeRuntime.runMain(program);",
    "import { Command } from 'some-ui';\nCommand.map(pipe(command, Command.as(1)), f);",
    "import { Command } from '@effect/ui';\nCommand.map(f);",
    "import { Router } from '@effect/ui';\nRouter.make(pipe(routes, Array.map(f)));",
  ],
});
