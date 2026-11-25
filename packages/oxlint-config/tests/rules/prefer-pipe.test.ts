import { ruleTester } from '#src/rule-tester.ts';
import { preferPipe } from '#src/rules/prefer-pipe.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'nestedCalls',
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
  ],
  valid: [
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
