import { resultFunctionName } from '#src/app/lint/result-function-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/result-function-name', resultFunctionName, {
  invalid: [
    {
      code: 'const imageDimensions = (data: Uint8Array): Result.Result<ImageSize, ValidationError> => { return decode(data); };',
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
    },
    {
      code: 'function imageDimensions(data: Uint8Array): Result.Result<ImageSize, ValidationError> { return decode(data); }',
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function declaration',
    },
    {
      code: 'const requireToken = (token: string): Effect.Effect<void, Refused> => { return check(token); };',
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require function annotated with an effect',
    },
    {
      code: 'function requireToken(token: string): boolean { return check(token); }',
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require function annotated with another type',
    },
    {
      code: "const requireSavedKey = Effect.fn('requireSavedKey')(function* (message: string) { return yield* load(message); });",
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require function built with Effect.fn',
    },
    {
      code: 'const requireOperator = Effect.fnUntraced(function* () { return yield* load(); });',
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require function built with Effect.fnUntraced',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const requireOperator = Fx.fnUntraced(function* () { return yield* load(); });",
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'an aliased import',
    },
  ],
  valid: [
    'const requireImageDimensions = (data: Uint8Array): Result.Result<ImageSize, ValidationError> => { return decode(data); };',
    'function requirePrompt(value: string): Result.Result<string, ValidationError> { return decode(value); }',
    {
      code: 'const violation = (rule: string): Result => { return build(rule); };',
      name: 'an unrelated type that is called Result',
    },
    {
      code: 'const requirePrompt = (value: string) => { return decode(value); };',
      name: 'a require function without an annotated return type',
    },
    {
      code: 'const loadSavedKey = Effect.fn("loadSavedKey")(function* () { return yield* load(); });',
      name: 'a function built with Effect.fn that is no require function',
    },
    {
      code: 'const isReady = (value: string): boolean => { return value.length > 0; };',
      name: 'a function that returns another type',
    },
    {
      code: 'const requirements = (value: string): Requirement => { return value; };',
      name: 'a name that only starts with the letters',
    },
    {
      code: 'const requireWritten = SAVE_OUTCOME.$match({ Written: (): Result.Result<void, Refused> => { return ok; } });',
      name: 'a handler of an object',
    },
  ],
});
