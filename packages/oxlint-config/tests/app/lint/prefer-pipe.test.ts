import { preferPipe } from '#src/app/lint/prefer-pipe.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'nestedCalls',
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

ruleTester.run('studio/prefer-pipe', preferPipe, {
  invalid: [
    {
      code: 'Array.reverse(Array.map(Array.filter(items, isLive), image));',
      errors: [ERROR],
    },
    {
      code: 'Array.take(Array.reverse(Array.getSomes(Array.map(items, previewUrl))), 4);',
      errors: [ERROR],
    },
    {
      code: "Option.getOrElse(Array.last(String.split(span, '.')), () => span);",
      errors: [ERROR],
    },
    {
      code: 'Effect.mapError(Effect.fromOption(Record.get(channels, format)), failure);',
      errors: [ERROR],
    },
    {
      code: String.raw`Effect.forEach(Array.filter(String.split(body, '\n'), String.isNonEmpty), answer);`,
      errors: [ERROR],
    },
    {
      code: 'Array.reverse((Array.map((Array.filter(items, isLive)), image)));',
      errors: [ERROR],
    },
    {
      code: "Result.map(Result.fromOption(Record['get'](workspace, name), fail), plan);",
      errors: [ERROR],
    },
    {
      code: 'Array.dedupe(Array.sort(Array.map(Array.filter(items, isLive), id), order));',
      errors: [
        {
          data: {
            depth: '4',
          },
          messageId: 'nestedCalls',
        },
      ],
    },
    {
      code: "import { Array, Option, pipe } from 'effect';\nOption.getOrElse(pipe(xs, Array.head), () => 0);",
      errors: [
        {
          data: {
            helper: 'Option.getOrElse',
          },
          messageId: 'pipedSubject',
        },
      ],
    },
    {
      code: "import { Array, pipe } from 'effect';\nArray.sort(pipe(xs, Array.map(id)), order);",
      errors: [PIPED],
    },
    {
      code: "import * as effect from 'effect';\neffect.Option.getOrElse(effect.pipe(xs, effect.Array.head), f);",
      errors: [PIPED],
    },
    {
      code: "import * as Opt from 'effect/Option';\nimport { pipe } from 'effect/Function';\nOpt.map(pipe(xs, head), f);",
      errors: [PIPED],
    },
    {
      code: "import { getOrElse } from 'effect/Option';\nimport { pipe as chain } from 'effect';\ngetOrElse(chain(xs, head), f);",
      errors: [PIPED],
    },
    {
      code: "import { Option } from 'effect';\nOption.getOrElse(xs.pipe(Array.head), f);",
      errors: [PIPED],
    },
    {
      code: "import { Option, pipe } from 'effect';\nOption.getOrElse((pipe(xs, Array.head)), f);",
      errors: [PIPED],
    },
    {
      code: "import { Array, Option, pipe } from 'effect';\nOption.getOrElse(\n  pipe(\n    xs,\n    Array.head,\n  ),\n  f,\n);",
      errors: [PIPED],
    },
    {
      code: "import { String, pipe } from 'effect';\nString.trimEnd(pipe(text, String.trim));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Array, pipe } from 'effect';\nArray.fromIterable(pipe(xs, Array.map(id)));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Option, pipe } from 'effect';\nOption.getOrThrow(pipe(xs, Array.head));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.fromOption(pipe(channels, Record.get(format)));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Effect, Option, pipe } from 'effect';\nOption.getOrElse(Option.map(pipe(xs, Array.head), f), g);",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.forEach(pipe(xs, Array.map(id)), f, { concurrency: 1 });",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.forEach(pipe(xs, Array.map(id)), (x) => work(x));",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.forEach(xs.pipe(Array.map(id)), function (x) { return work(x); });",
      errors: [PIPED],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.forkChild(task.pipe(Effect.map(f)));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.forkDetach(pipe(task, Effect.map(f)));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.forkChild(pipe(task, Effect.map(f)), { startImmediately: true });",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.catchTag(pipe(task, Effect.map(f)), 'NotFound', recover);",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.withSpan(pipe(task, Effect.map(f)), 'load');",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.forkIn(pipe(task, Effect.map(f)), scope, { startImmediately: true });",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.replicateEffect(pipe(task, Effect.map(f)), 3);",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.fromOption(pipe(xs, Array.head), () => 'missing');",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.catch(pipe(task, Effect.map(f)), recover);",
      errors: [PIPED],
    },
    {
      code: "import { Stream, pipe } from 'effect';\nStream.catch(pipe(source, Stream.map(f)), recover);",
      errors: [PIPED],
    },
    {
      code: "import { Effect, pipe } from 'effect';\nEffect.let(pipe(task, Effect.map(f)), 'total', total);",
      errors: [PIPED],
    },
    {
      code: "import { Array, pipe } from 'effect';\nArray.let(pipe(xs, Array.map(f)), 'total', total);",
      errors: [PIPED],
    },
    {
      code: "import { Option, pipe } from 'effect';\nOption.liftPredicate(pipe(xs, Array.head), isLive);",
      errors: [PIPED],
    },
    {
      code: "import { Array, pipe } from 'effect';\nArray.replicate(pipe(xs, Array.head), 3);",
      errors: [PIPED],
    },
    {
      code: "import { Boolean, pipe } from 'effect';\nBoolean.match(pipe(xs, Array.isArrayEmpty), { onFalse, onTrue });",
      errors: [PIPED],
    },
    {
      code: "import { Stream, pipe } from 'effect';\nStream.mergeAll(pipe(streams, Array.map(f)), { concurrency: 2 });",
      errors: [PIPED],
    },
    {
      code: "import { Layer, pipe } from 'effect';\nLayer.provide(pipe(xs, Layer.merge), other);",
      errors: [PIPED],
    },
    {
      code: "import { Layer, pipe } from 'effect';\nLayer.build(pipe(xs, Layer.merge));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Flag } from 'effect/cli';\nFlag.optional(Flag.String('name').pipe(Flag.withDescription('The name')));",
      errors: [PIPED_STEP],
    },
    {
      code: "import { Flag } from 'effect/unstable/cli';\nFlag.optional(Flag.String('name').pipe(Flag.withDescription('The name')));",
      errors: [PIPED_STEP],
    },
  ],
  valid: [
    "import { Option, pipe } from 'effect';\nOption.getOrElse(f, pipe(xs, Array.head));",
    "import { Array, pipe } from 'effect';\nArray.sort(order)(pipe(xs, Array.map(id)));",
    "import { Option, pipe } from 'effect';\nOption.getOrElse(pipe(xs, Array.head));",
    "import { Option, pipe } from 'effect';\npipe(xs, Array.head, Option.getOrElse(() => 0));",
    "import { Option, pipe } from 'effect';\nOption.getOrElse(...pipe(xs, Array.head));",
    "import { Option } from 'effect';\nOption.getOrElse(xs, () => 0);",
    "import { Option } from 'effect';\nOption.getOrElse(pipeline(xs), () => 0);",
    "import { Option } from 'effect';\nOption.getOrElse(xs.pipeline(Array.head), f);",
    "import { Option } from 'effect';\nOption.getOrElse(pipe(xs, Array.head), f);",
    "import { Option, pipe } from 'lodash';\nOption.getOrElse(pipe(xs, head), f);",
    "import { Option, pipe } from 'effect';\nOption.some(pipe(xs, Array.head));",
    "import { Effect, pipe } from 'effect';\nEffect.succeed(pipe(xs, Array.head));",
    "import { Effect, pipe } from 'effect';\nEffect.forEach(pipe(xs, Array.head), f);",
    "import { Effect, pipe } from 'effect';\nEffect.forEach(f, { concurrency: 1 });",
    "import { Effect, pipe } from 'effect';\nEffect.forEach((x) => work(pipe(x, Array.head)), { concurrency: 1 });",
    "import { Effect } from 'effect';\nEffect.zip(other.pipe(Effect.map(f)), { concurrent: true });",
    "import { Effect, pipe } from 'effect';\nEffect.zip(pipe(other, Effect.map(f)));",
    "import { Effect } from 'effect';\nEffect.forkChild({ startImmediately: true });",
    "import { Effect } from 'effect';\nEffect.forkChild(task);",
    "import { Effect, pipe } from 'effect';\nEffect.catchTag('NotFound', pipe(xs, recover));",
    "import { Effect, pipe } from 'effect';\nEffect.provide(pipe(layers, Layer.merge));",
    "import { Effect } from 'effect';\nEffect.fromOption(option, () => 'missing');",
    "import { Effect } from 'effect';\nEffect.catch(recover);",
    "import { Array, pipe } from 'effect';\nArray.replicate(3)(pipe(xs, Array.head));",
    "import { Layer, pipe } from 'effect';\nLayer.build(layer);",
    "import { Flag } from 'effect/cli';\nFlag.optional(Flag.String('name'));",
    "import { Schema, pipe } from 'effect';\nSchema.decodeUnknownSync(pipe(xs, Array.head), f);",
    "import { Array, pipe } from 'effect';\nArray.sortBy(pipe(xs, Array.map(id)), byName, byAge);",
    "import { String, pipe } from 'effect';\nString.trimEnd(text);",
    "import { Array, Option, pipe } from 'effect';\nOption.getOrElse(Array.head(xs), f);",
    "import { Option, pipe } from 'effect';\nLocal.getOrElse(pipe(xs, Array.head), f);",

    'pipe(items, Array.filter(isLive), Array.map(image), Array.reverse);',
    "pipe(span, String.split('.'), Array.last, Option.getOrElse(() => span));",
    'Option.getOrElse(Array.head(items), () => fallback);',
    'Record.get(channels, format).pipe(Effect.fromOption, Effect.mapError(failure));',
    'Array.map(items, (item) => Array.map(Array.filter(item.parts, isLive), id));',
    'Array.map(Array.filter(items, isLive), (item) => Option.map(Array.head(item.parts), id));',
    'Schema.optionalKey(Schema.Struct(Struct.pick(fields, keys)));',
    'Schema.decodeEffect(Schema.fromJsonString(Schema.toCodecJson(Value)));',
    'Array.reverse(lodash.map(Array.filter(items, isLive), image));',
    'Array.reverse(Array.map(...Array.filter(items, isLive)));',
    'Array[method](Array.map(Array.filter(items, isLive), image));',
  ],
});
