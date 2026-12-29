import { preferPipe } from '#src/app/lint/prefer-pipe.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a nest of data-first calls reports.
 */
const NESTED = {
  messageId: 'nestedCalls',
};

/**
 * The diagnostic a nest of calls that each take their subject alone reports.
 */
const NESTED_STEPS = {
  messageId: 'nestedSteps',
};

/**
 * The diagnostic a `dual` helper wrapped around a `pipe` reports.
 */
const PIPED = {
  messageId: 'pipedSubject',
};

/**
 * The diagnostic a unary helper wrapped around a `pipe` reports.
 */
const PIPED_STEP = {
  messageId: 'pipedSubjectStep',
};

ruleTester.run('house/prefer-pipe', preferPipe, {
  invalid: [
    {
      code: 'Array.reverse(Array.map(Array.filter(items, isLive), image));',
      errors: [NESTED],
    },
    {
      code: "Option.getOrElse(Array.last(String.split(span, '.')), () => span);",
      errors: [NESTED],
    },
    {
      code: 'Effect.map(Effect.map(Effect.map(task, f), g), h);',
      errors: [NESTED],
      name: 'data-first calls that take more than the subject',
    },
    {
      code: 'Effect.map(Effect.exit(Effect.succeed(value)), f);',
      errors: [NESTED],
      name: 'a nest over a constructor',
    },
    {
      code: 'Effect.exit(Effect.scoped(Effect.succeed(1)));',
      errors: [NESTED],
      name: 'a nest of steps deeper than two is reported once, by depth',
    },
    {
      code: 'Effect.map(Effect.exit(Effect.scoped(task)), f);',
      errors: [NESTED],
    },
    {
      code: 'Effect.exit(Effect.map(Effect.scoped(task), f));',
      errors: [NESTED],
    },
    {
      code: 'Effect.exit(Effect.scoped(task));',
      errors: [NESTED_STEPS],
      name: 'two calls that each take their subject alone',
    },
    {
      code: 'HashMap.endMutation(HashMap.beginMutation(map));',
      errors: [NESTED_STEPS],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.exit(Effect.scoped(task.pipe(Effect.asVoid)));",
      errors: [NESTED_STEPS],
      name: 'a call over a pipe inside a nest of steps is part of the nest',
    },
    {
      code: "import { Array, Option, pipe } from 'effect';\nOption.getOrElse(pipe(xs, Array.head), () => 0);",
      errors: [PIPED],
    },
    {
      code: "import { Option } from 'effect';\nOption.getOrElse(xs.pipe(Array.head), f);",
      errors: [PIPED],
    },
    {
      code: "import * as Opt from 'effect/Option';\nimport { pipe } from 'effect/Function';\nOpt.map(pipe(xs, head), f);",
      errors: [PIPED],
      name: 'a module imported from its own path',
    },
    {
      code: "import { Array, Option, pipe } from 'effect';\nOption.getOrElse(Option.map(pipe(xs, Array.head), f), g);",
      errors: [PIPED],
      name: 'a call over a pipe nested under another',
    },
    {
      code: "import { Effect } from 'effect';\nEffect.forkChild(task.pipe(Effect.map(f)), { startImmediately: true });",
      errors: [PIPED],
    },
    {
      code: "import { String, pipe } from 'effect';\nString.trimEnd(pipe(text, String.trim));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.forkChild(task.pipe(Effect.map(f)));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Flag } from 'effect/unstable/cli';\nFlag.optional(Flag.String('name').pipe(Flag.withDescription('The name')));",
      errors: [PIPED_STEP],
      name: 'a module of effect/unstable',
    },
    {
      code: "import { AnthropicConfig } from '@effect/ai-anthropic';\nAnthropicConfig.withClientTransform(program.pipe(Effect.asVoid), f);",
      errors: [PIPED],
      name: 'a helper of another Effect package',
    },
  ],
  valid: [
    {
      code: 'Effect.map(Effect.exit(task), f);',
      name: 'one step under a data-first call',
    },
    {
      code: 'Option.some(Option.some(value));',
      name: 'constructors are no steps',
    },
    'Option.toArray(Option.fromNullishOr(value));',
    'Option.getOrThrow(Option.fromNullOr(element));',
    'Effect.fromOption(Option.fromUndefinedOr(decoder));',
    'Option.flatMap(Option.liftPredicate(isName));',
    {
      code: 'Effect.andThen(Effect.fail(error));',
      name: 'a data-last call is no step',
    },
    {
      code: 'Effect.scoped(Effect.suspend(build));',
      name: 'a constructor from a thunk is no step',
    },
    {
      code: 'Array.reverse(Array.sort(items));',
      name: 'two steps over arrays, which have no pipe method',
    },
    'Option.getOrElse(Array.head(items), () => fallback);',
    'pipe(items, Array.filter(isLive), Array.map(image), Array.reverse);',
    'Array.map(items, (item) => Array.map(Array.filter(item.parts, isLive), id));',
    'Array.reverse(lodash.map(Array.filter(items, isLive), image));',
    'Array.reverse(Array.map(...Array.filter(items, isLive)));',
    "import { Option, pipe } from 'effect';\nOption.getOrElse(f, pipe(xs, Array.head));",
    "import { Array, pipe } from 'effect';\nArray.sort(order)(pipe(xs, Array.map(id)));",
    "import { Option, pipe } from 'effect';\nOption.getOrElse(pipe(xs, Array.head));",
    "import { Option } from 'effect';\nimport { pipe } from 'lodash';\nOption.getOrElse(pipe(xs, head), f);",
    "import { Option, pipe } from 'lodash';\nOption.getOrElse(pipe(xs, head), f);",
    "import { Effect, pipe } from 'effect';\nEffect.succeed(pipe(xs, Array.head));",
    "import { Effect } from 'effect';\nEffect.zip(other.pipe(Effect.map(f)), { concurrent: true });",
    "import { Effect, pipe } from 'effect';\nEffect.catchTag('NotFound', pipe(xs, recover));",
    "import { Effect } from 'effect';\nEffect.forkChild(task);",
    "import { Schema, pipe } from 'effect';\nSchema.decodeUnknownSync(pipe(xs, Array.head), f);",
  ],
});
