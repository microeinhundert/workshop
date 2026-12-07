import { preferPipe } from '#src/app/lint/prefer-pipe.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a nest of data-first calls reports.
 */
const ERROR = {
  messageId: 'nestedCalls',
};

/**
 * The diagnostic a unary helper wrapped around a `pipe` reports.
 */
const PIPED_STEP = {
  messageId: 'pipedSubjectStep',
};

ruleTester.run('house/prefer-pipe, what effecttsgo/missed-pipeable-opportunity owns and what it leaves', preferPipe, {
  invalid: [
    // Nests that `effecttsgo/missed-pipeable-opportunity` does not report: it counts the calls that take the subject alone,
    // over values with a `pipe` method; fewer than two of them, or arrays and strings, are left to this rule.
    {
      code: 'Effect.map(Effect.map(Effect.map(task, f), g), h);',
      errors: [ERROR],
    },
    {
      code: 'Effect.map(Effect.exit(Effect.succeed(1)), f);',
      errors: [ERROR],
    },
    {
      code: 'Effect.map(Effect.exit(Effect.succeed(value)), f);',
      errors: [ERROR],
    },
    {
      code: 'Stream.map(Stream.map(Stream.map(Stream.make(1), f), g), h);',
      errors: [ERROR],
    },
    {
      code: 'String.trimEnd(String.trim(String.toUpperCase(text)));',
      errors: [ERROR],
    },
    {
      code: 'Array.reverse(Array.dedupe(Array.getSomes(items)));',
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect';\nEffect.exit(Effect.succeed(1).pipe(Effect.scoped));",
      errors: [PIPED_STEP],
    },
  ],
  valid: [
    // Owned by `effecttsgo/missed-pipeable-opportunity`: two or more nested calls that take the subject alone, over values
    // that have a `pipe` method.
    'Effect.exit(Effect.scoped(Effect.succeed(1)));',
    'Effect.exit(Effect.scoped(task));',
    'Effect.exit(Effect.succeed(value));',
    'Effect.map(Effect.exit(Effect.scoped(task)), f);',
    'Effect.exit(Effect.map(Effect.scoped(task), f));',
    'Effect.map(Effect.scoped(Effect.map(Effect.exit(task), f)), g);',
    'Option.some(Option.some(Option.some(1)));',
    'Option.getOrElse(Option.flatten(Option.some(value)), f);',
    'Effect.map(Effect.exit(Effect.fromOption(option)), f);',
    'Option.getOrElse(Option.flatten(Option.flatten(nested)), f);',
    'Chunk.dedupe(Chunk.reverse(Chunk.reverse(chunk)));',
    // A call over a `pipe` inside such a nest is part of what that rule reports.
    "import { Effect } from 'effect';\nEffect.exit(Effect.scoped(task.pipe(Effect.asVoid)));",
    "import { Effect, pipe } from 'effect';\nEffect.exit(Effect.scoped(pipe(task, Effect.asVoid)));",
  ],
});
