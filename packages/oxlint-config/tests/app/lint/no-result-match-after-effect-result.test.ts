import { noResultMatchAfterEffectResult } from '#src/app/lint/no-result-match-after-effect-result.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of an outcome that only `Result.match` reads, naming the binding.
 */
const error = (name: string) => {
  return {
    data: {
      name,
    },
    messageId: 'effectMatch',
  };
};

/**
 * A generator body around the given statements.
 */
const inGenerator = (body: string) => {
  return `import { Effect, pipe, Result } from 'effect';\nconst run = Effect.gen(function* () {\n${body}\n});`;
};

ruleTester.run('house/no-result-match-after-effect-result', noResultMatchAfterEffectResult, {
  invalid: [
    {
      code: inGenerator('const outcome = yield* Effect.result(save);\nreturn Result.match(outcome, { onFailure: failed, onSuccess: saved });'),
      errors: [error('outcome')],
      name: 'data-first Result.match',
    },
    {
      code: inGenerator('const outcome = yield* Effect.result(save);\nreturn outcome.pipe(Result.match({ onFailure: failed, onSuccess: saved }));'),
      errors: [error('outcome')],
      name: 'Result.match in a pipe method',
    },
    {
      code: inGenerator('const outcome = yield* Effect.result(save);\nreturn pipe(outcome, Result.match({ onFailure: failed, onSuccess: saved }));'),
      errors: [error('outcome')],
      name: 'Result.match in a pipe function',
    },
    {
      code: inGenerator('const outcome = yield* save.pipe(Effect.result);\nconst shown = Result.match(outcome, { onFailure: failed, onSuccess: saved });\nreturn shown;'),
      errors: [error('outcome')],
      name: 'Effect.result as the last step of a pipe',
    },
    {
      code: "import * as Fx from 'effect/Effect';\nimport * as R from 'effect/Result';\nconst run = Fx.gen(function* () {\nconst outcome = yield* Fx.result(save);\nreturn R.match(outcome, handlers);\n});",
      errors: [error('outcome')],
      name: 'namespace imports under other names',
    },
    {
      code: inGenerator('const outcome = yield* Effect.result(save);\nreturn yield* Result.match(outcome, { onFailure: retry, onSuccess: Effect.succeed });'),
      errors: [
        {
          data: {
            name: 'outcome',
          },
          messageId: 'effectMatchEffect',
        },
      ],
      name: 'a yielded match, whose handlers return effects',
    },
    {
      code: inGenerator('const outcome = yield* Effect.result(save);\nyield* outcome.pipe(Result.match({ onFailure: retry, onSuccess: report }));'),
      errors: [
        {
          data: {
            name: 'outcome',
          },
          messageId: 'effectMatchEffect',
        },
      ],
      name: 'a yielded match in a pipe',
    },
  ],
  valid: [
    // The outcome is read besides the match, or not by a match at all.
    inGenerator('const outcome = yield* Effect.result(save);\nyield* Effect.log(outcome);\nreturn Result.match(outcome, { onFailure: failed, onSuccess: saved });'),
    inGenerator('const outcome = yield* Effect.result(save);\nif (Result.isFailure(outcome)) {\nreturn failed(outcome.failure);\n}\nreturn outcome.success;'),
    inGenerator('const outcome = yield* Effect.result(save);\nreturn Result.mapError(outcome, describe);'),
    inGenerator('const outcome = yield* Effect.result(save);\nreturn outcome.pipe(Result.match(handlers), describe);'),
    // The match reads a result the effect did not yield, or the binding can change.
    inGenerator('const outcome = parse(input);\nreturn Result.match(outcome, handlers);'),
    inGenerator('let outcome = yield* Effect.result(save);\noutcome = Result.succeed(1);\nreturn Result.match(outcome, handlers);'),
    inGenerator('const outcome = yield* Effect.exit(save);\nreturn Result.match(outcome, handlers);'),
    inGenerator('const { failure } = yield* Effect.result(save);\nreturn failure;'),
    inGenerator('return yield* Effect.match(save, { onFailure: failed, onSuccess: saved });'),
  ],
});
