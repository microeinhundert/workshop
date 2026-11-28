import { ruleTester } from '#src/rule-tester.ts';
import { preferPipe } from '#src/rules/prefer-pipe.ts';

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
    "import { Schema, pipe } from 'effect';\nSchema.decodeUnknownSync(pipe(xs, Array.head), f);",
    "import { Array, pipe } from 'effect';\nArray.sortBy(pipe(xs, Array.map(id)), byName, byAge);",
    "import { String, pipe } from 'effect';\nString.trimEnd(text);",
    "import { Layer, pipe } from 'effect';\nLayer.provide(pipe(xs, Layer.merge), other);",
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
