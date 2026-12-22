import { resultFunctionName } from '#src/app/lint/result-function-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of Effect's `Result`.
 */
const RESULT = "import { Result } from 'effect';\n";

ruleTester.run('house/result-function-name', resultFunctionName, {
  invalid: [
    {
      code: `${RESULT}const imageDimensions = (data: Uint8Array): Result.Result<ImageSize, ValidationError> => { return decode(data); };`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
    },
    {
      code: "import type { Result } from 'effect/Result';\nconst imageDimensions = (data: Uint8Array): Result<ImageSize, ValidationError> => { return decode(data); };",
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a Result imported on its own',
    },
    {
      code: "import { Result as R } from 'effect';\nconst imageDimensions = (data: Uint8Array): R.Result<ImageSize, ValidationError> => { return decode(data); };",
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: `${RESULT}function imageDimensions(data: Uint8Array): Result.Result<ImageSize, ValidationError> { return decode(data); }`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function declaration',
    },
    {
      code: `${RESULT}const parseUrl = (value: string) => { return Result.gen(function* () { return yield* decode(value); }); };`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function that returns Result.gen',
    },
    {
      code: `${RESULT}const invalid = (message: string) => Result.fail(failure(message));`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'an expression body that is a Result constructor call',
    },
    {
      code: `${RESULT}const members = (value: string) => { if (!value) { return Result.fail(refused()); } return Result.succeed(value); };`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'returns in nested blocks',
    },
    {
      code: `${RESULT}class Composition { revise(value: string) { return Result.map(check(value), (checked) => { return checked; }); } }`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a class method',
    },
    {
      code: 'const requireToken = (token: string): Effect.Effect<void, Refused> => { return check(token); };',
      errors: [
        {
          messageId: 'requireOtherType',
        },
      ],
      name: 'a require function annotated with an effect',
    },
    {
      code: 'function requireToken(token: string): boolean { return check(token); }',
      errors: [
        {
          messageId: 'requireOtherType',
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
      name: 'an aliased Effect import',
    },
    {
      code: 'class Gate { requireOpen(): boolean { return true; } }',
      errors: [
        {
          messageId: 'requireOtherType',
        },
      ],
      name: 'a require method annotated with another type',
    },
    {
      code: "import { Effect } from 'effect';\nconst requireBuild = Effect.gen(function* () { return yield* load(); });",
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require constant bound to an Effect.gen effect',
    },
    {
      code: "import { Effect } from 'effect';\nconst requireBuild = Effect.gen(function* () { return yield* load(); }).pipe(Effect.orDie, Effect.asVoid);",
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require constant bound to a pipe of an Effect.gen effect',
    },
    {
      code: "import { Effect, pipe } from 'effect';\nconst requireBuild = pipe(Effect.gen(function* () { return yield* load(); }), Effect.orDie, Effect.asVoid);",
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require constant bound to the pipe function applied to an Effect.gen effect',
    },
    {
      code: "const gate = { requireOpen: Effect.fn('requireOpen')(function* () { return yield* load(); }) };",
      errors: [
        {
          messageId: 'requireWithoutResult',
        },
      ],
      name: 'a require member built with Effect.fn',
    },
    {
      code: 'const placeImage = (value: string) => { return composition.requireAttachedReference(value); };',
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function that returns a call of a require method',
    },
    {
      code: 'const placeImage = (value: string) => requireImage(value);',
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function that returns a call of a require function',
    },
    {
      code: 'class Gate { requireClose = (): boolean => { return false; }; }',
      errors: [
        {
          messageId: 'requireOtherType',
        },
      ],
      name: 'a require class field annotated with another type',
    },
  ],
  valid: [
    {
      code: 'const requireTrimmed = (value: string) => { return requireValue(value); };',
      name: 'a require function that returns a require call',
    },
    `${RESULT}const requireImageDimensions = (data: Uint8Array): Result.Result<ImageSize, ValidationError> => { return decode(data); };`,
    `${RESULT}function requirePrompt(value: string): Result.Result<string, ValidationError> { return decode(value); }`,
    `${RESULT}const requireValue = (value: string) => Result.succeed(value);`,
    `${RESULT}class Composition { requireRevision(value: string) { return Result.gen(function* () { return yield* check(value); }); } }`,
    {
      code: "import type { Result } from './result.ts'; const violation = (rule: string): Result => { return build(rule); };",
      name: 'an unrelated type that is called Result',
    },
    {
      code: `${RESULT}const read = (result: string) => { return Result.getOrThrow(result); };`,
      name: 'a function that unwraps a Result',
    },
    {
      code: `${RESULT}const apply = (value: string) => { return () => { return Result.succeed(value); }; };`,
      name: 'a function that returns a function',
    },
    {
      code: "import { Effect } from 'effect';\nconst loadBuild = Effect.gen(function* () { return yield* load(); });",
      name: 'an Effect.gen constant that is no require constant',
    },
    {
      code: "import { Effect } from './local.ts';\nconst requireBuild = Effect.gen(function* () { return yield* load(); });",
      name: 'an Effect that is not the one of the effect package',
    },
    {
      code: 'const requirePrompt = (value: string) => { return decode(value); };',
      name: 'a require function that returns something unknown',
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
      code: `${RESULT}const requireWritten = SAVE_OUTCOME.$match({ Written: (): Result.Result<void, Refused> => { return ok; } });`,
      name: 'a handler of an object',
    },
    {
      code: `${RESULT}const handlers = { onNone: () => { return Result.fail(refused()); } };`,
      name: 'a member of an object that returns a Result',
    },
  ],
});
