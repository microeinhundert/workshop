import { noVariadicCallback } from '#src/app/lint/no-variadic-callback.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports, with the callback its message names.
 */
const error = (callback: string) => {
  return {
    data: {
      callback,
    },
    messageId: 'variadicCallback',
  };
};

ruleTester.run('house/no-variadic-callback', noVariadicCallback, {
  invalid: [
    {
      code: "import { Console, Effect } from 'effect';\nconst program = Effect.forEach(lines, Console.log);",
      errors: [error('Console.log')],
      name: 'Effect.forEach',
    },
    {
      code: "import { Console, Effect } from 'effect';\nconst program = Effect.forEach(lines, Console.error, { concurrency: 1 });",
      errors: [error('Console.error')],
      name: 'Effect.forEach with options',
    },
    {
      code: "import { Array, Console } from 'effect';\nconst steps = Array.map(lines, Console.warn);",
      errors: [error('Console.warn')],
      name: 'Array.map data-first',
    },
    {
      code: "import { Array, Console, pipe } from 'effect';\nconst steps = pipe(lines, Array.map(Console.info));",
      errors: [error('Console.info')],
      name: 'Array.map data-last',
    },
    {
      code: "import { Console as Out, Effect } from 'effect';\nconst program = Effect.forEach(lines, Out.debug);",
      errors: [error('Console.debug')],
      name: 'an aliased import',
    },
    {
      code: "import { Console } from 'effect';\nconst steps = lines.map(Console.log);",
      errors: [error('Console.log')],
      name: 'the native map method',
    },
    {
      code: "import { Effect } from 'effect';\nconst program = Effect.forEach(lines, Effect.logInfo);",
      errors: [error('Effect.logInfo')],
      name: 'a logging helper of Effect',
    },
    {
      code: "import { Console, Stream } from 'effect';\nconst printed = stream.pipe(Stream.mapEffect(Console.log));",
      errors: [error('Console.log')],
      name: 'a stream mapped data-last',
    },
    {
      code: "import { Console } from 'effect';\nconst program = printLines(lines, Console.log);",
      errors: [error('Console.log')],
      name: "a wrapper whose parameter hides the helper's index",
    },
    {
      code: "import { Console, Effect } from 'effect';\nconst program = Effect.flatMap(Console.log);",
      errors: [error('Console.log')],
      name: 'a helper that passes one value today',
    },
    {
      code: "import { Cause, Console } from 'effect';\nconst printed = cause.pipe(Cause.pretty, Console.error);",
      errors: [error('Console.error')],
      name: 'a pipe step',
    },
  ],
  valid: [
    "import { Console, Effect } from 'effect';\nconst program = Effect.forEach(lines, (line) => Console.log(line));",
    "import { Console } from 'effect';\nconst program = printLines(lines, (line) => Console.log(line));",
    "import { Console } from 'effect';\nconst program = Console.log(lines);",
    "import { Effect } from 'effect';\nconst program = Effect.forEach(lines, print);",
    "import { Console } from 'other';\nconst steps = lines.map(Console.log);",
    "import { Console } from 'effect';\nconst Local = { log: (line: string) => line };\nconst steps = lines.map(Local.log);",
  ],
});
