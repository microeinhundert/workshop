import { noEffectRunInComponents } from '#src/app/lint/no-effect-run-in-components.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of each run in a component module.
 */
const RUN_ERROR = {
  messageId: 'runInComponent',
};

/**
 * A module that defines a component.
 */
const COMPONENT = "import { Html } from '@effect/ui/html';\nimport { Effect } from 'effect';\nexport const Card = Html.component(definition).make(behaviour);\n";

ruleTester.run('studio/no-effect-run-in-components', noEffectRunInComponents, {
  invalid: [
    {
      code: "import { Html } from '@effect/ui/html';\nimport { Effect } from 'effect';\nexport default Html.component(definition).make(behaviour);\nEffect.runFork(Effect.void);",
      errors: [RUN_ERROR],
      name: 'a component in the default export',
    },
    {
      code: "import { Html } from '@effect/ui/html';\nimport { Effect } from 'effect';\nexport const cards = { card: Html.component(definition).make(behaviour) };\nEffect.runFork(Effect.void);",
      errors: [RUN_ERROR],
      name: 'a component in an object property',
    },
    {
      code: "import { Html } from '@effect/ui/html';\nimport { Effect } from 'effect';\nexport const cardOf = (name) => { return Html.component({ name }).make(behaviour); };\nEffect.runFork(Effect.void);",
      errors: [RUN_ERROR],
      name: 'a component returned from a factory',
    },
    {
      code: `${COMPONENT}const run = Effect.runPromiseWith(services);`,
      errors: [RUN_ERROR],
    },
    {
      code: `${COMPONENT}Effect.runSyncWith(services)(Effect.void);`,
      errors: [RUN_ERROR],
    },
    {
      code: `${COMPONENT}Effect.runFork(Effect.void);`,
      errors: [RUN_ERROR],
    },
    {
      code: "import { Html } from '@effect/ui/html';\nimport * as Fx from 'effect/Effect';\nconst Card = Html.component(definition).make(behaviour);\nFx.runPromise(Fx.void);",
      errors: [RUN_ERROR],
    },
    {
      code: "import { Html } from '@effect/ui/html';\nimport { runPromiseWith } from 'effect/Effect';\nconst Card = Html.component(definition).make(behaviour);\nrunPromiseWith(services)(task);",
      errors: [RUN_ERROR],
    },
    {
      code: "import { Html } from '@effect/ui/html';\nimport { runFork as fork, succeed } from 'effect/Effect';\nconst Card = Html.component(definition).make(behaviour);",
      errors: [RUN_ERROR],
    },
  ],
  valid: [
    "import { runPromiseWith } from 'effect/Effect';\nconst run = runPromiseWith(services);",
    "import { Html } from '@effect/ui/html';\nimport { succeed } from 'effect/Effect';\nconst Card = Html.component(definition).make(behaviour);",
    "import { Html } from '@effect/ui/html';\nimport { runPromise } from './runner.ts';\nconst Card = Html.component(definition).make(behaviour);",
    "import { Effect } from 'effect';\nconst run = Effect.runPromiseWith(services);",
    `${COMPONENT}const ready = Effect.succeed(1);`,
    "import { Html } from '@effect/ui/html';\nconst Effect = { runFork: (effect) => effect };\nconst Card = Html.component(definition).make(behaviour);\nEffect.runFork(task);",
  ],
});
