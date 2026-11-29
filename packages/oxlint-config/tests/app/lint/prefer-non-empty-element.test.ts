import { preferNonEmptyElement } from '#src/app/lint/prefer-non-empty-element.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'nonEmpty',
};

ruleTester.run('studio/prefer-non-empty-element', preferNonEmptyElement, {
  invalid: [
    {
      code: "import { Array, String } from 'effect';\nconst first = Array.head(String.split(line, ','));",
      errors: [ERROR],
    },
    {
      code: "import { Array, String } from 'effect';\nconst last = Array.last(String.split(line, ','));",
      errors: [ERROR],
    },
    {
      code: "import { Array, pipe, String } from 'effect';\nconst first = pipe(line, String.split(','), Array.head);",
      errors: [ERROR],
    },
    {
      code: "import { Array, pipe, String } from 'effect';\nconst last = pipe(line, String.trim, String.split(','), Array.last, Option.getOrElse(() => ''));",
      errors: [ERROR],
    },
    {
      code: "import * as Arr from 'effect/Array';\nimport * as Str from 'effect/String';\nconst first = Arr.head(Str.split(line, ','));",
      errors: [ERROR],
    },
    {
      code: "import { Array, String } from 'effect';\nconst first = line.pipe(String.split(','), Array.head);",
      errors: [ERROR],
      name: 'the pipe method',
    },
    {
      code: "import { Array, String } from 'effect';\nconst first = String.split(line, ',').pipe(Array.head);",
      errors: [ERROR],
      name: 'the pipe method of a split',
    },
    {
      code: "import { Array, Function, String } from 'effect';\nconst last = Function.pipe(line, String.split(','), Array.last);",
      errors: [ERROR],
      name: 'Function.pipe',
    },
    {
      code: "import { Array, pipe, String } from 'effect';\nconst first = pipe(String.split(line, ','), Array.head);",
      errors: [ERROR],
      name: 'a pipe that starts from a split',
    },
    {
      code: "import { Array, String } from 'effect';\nconst first = Array.head(String.split(',')(line));",
      errors: [ERROR],
      name: 'a curried split applied to its text',
    },
  ],
  valid: [
    {
      code: "import { Array, String } from 'effect';\nconst first = Array.headNonEmpty(String.split(line, ','));",
    },
    {
      code: "import { Array, pipe, String } from 'effect';\nconst last = pipe(line, String.split(','), Array.lastNonEmpty);",
    },
    {
      code: "import { Array, String } from 'effect';\nconst first = Array.head(String.split(line, ',').slice(1));",
    },
    {
      code: "import { Array, pipe, String } from 'effect';\nconst first = pipe(line, String.split(','), Array.map(String.trim), Array.head);",
    },
    {
      code: "import { Array } from 'effect';\nconst first = Array.head(lines);",
    },
    {
      code: "import { Array, pipe } from 'effect';\nconst first = pipe(lines, Array.head);",
    },
    {
      code: "import { Array } from 'effect';\nconst first = lines.pipe(Array.head);",
    },
    {
      code: "import { Array, String } from 'effect';\nconst first = line.pipe(String.split(','), Array.map(String.trim), Array.head);",
    },
    {
      code: "import { String } from 'effect';\nimport { Array } from 'other';\nconst first = Array.head(String.split(line, ','));",
    },
  ],
});
